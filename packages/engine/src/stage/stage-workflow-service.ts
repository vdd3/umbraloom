/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ChangeService } from '../change/change-service';
import type { CoreHandle } from '../core/core-registry';
import type { Delivery } from '../delivery/delivery-schema';
import type { DeliveryRegistry } from '../delivery/delivery-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import { ensureValidId } from '../ids';
import type { SpecScope } from '../spec/spec-schema';
import type { SpecStore } from '../spec/spec-store';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  defaultStageWorkflow,
  stageWorkflowPath,
  stageWorkflowSchema,
  type StagePlan,
  type StageSpecKindMode,
  type StageWorkflow,
} from './stage-schema';

export interface StageWorkflowServiceOptions {
  deliveries: DeliveryRegistry;
  specs: SpecStore;
  changes: ChangeService;
  events: EventLog;
}

export interface StageGateResult {
  stageId: string;
  specKinds: string[];
  specKindMode: StageSpecKindMode;
  ready: boolean;
  specIds: string[];
  missingSpecKinds: string[];
  openChangeIds: string[];
  previousStageIdsNotDone: string[];
}

export interface StageAdvanceResult {
  workflow: StageWorkflow;
  completedStageId: string;
  currentStageId: string | null;
}

export interface StageReopenResult {
  workflow: StageWorkflow;
  stageId: string;
  resetStageIds: string[];
  changed: boolean;
}

export class StageWorkflowService {
  constructor(private readonly options: StageWorkflowServiceOptions) {}

  async get(core: CoreHandle, deliveryId: string): Promise<StageWorkflow> {
    ensureValidId(deliveryId, 'Delivery ID');
    await this.options.deliveries.get(core, deliveryId);
    return this.readWorkflow(core, deliveryId);
  }

  async setPlan(core: CoreHandle, deliveryId: string, plan: StagePlan): Promise<StageWorkflow> {
    ensureValidId(deliveryId, 'Delivery ID');
    return core.locks.withLock(`delivery:${deliveryId}`, async () => {
      await this.getActiveDelivery(core, deliveryId);
      const current = await this.readWorkflow(core, deliveryId);
      if (current.stages.some((stage) => stage.status === 'done')) {
        throw new EngineError(
          'STAGE_PLAN_LOCKED',
          `Stage plan for delivery "${deliveryId}" cannot be replaced after a stage is done.`,
          'Set the custom plan before completing the first stage, or create a new delivery.',
        );
      }

      const stages: StageWorkflow['stages'] = plan.stages.map((stage, index) => ({
        ...stage,
        status: index === 0 ? 'active' : 'pending',
      }));
      const workflow: StageWorkflow = {
        schemaVersion: 2,
        deliveryId,
        stages,
      };
      await core.storage.write(stageWorkflowPath(deliveryId), stringifyYaml(workflow));
      await this.options.events.append(core, {
        type: 'stage.plan-set',
        deliveryId,
        payload: {
          stageIds: stages.map((stage) => stage.id),
        },
      });
      return workflow;
    });
  }

  async gate(core: CoreHandle, deliveryId: string, stageId: string): Promise<StageGateResult> {
    ensureValidId(deliveryId, 'Delivery ID');
    ensureValidId(stageId, 'Stage ID');
    const delivery = await this.options.deliveries.get(core, deliveryId);
    const workflow = await this.readWorkflow(core, deliveryId);
    return this.evaluateGate(core, delivery, workflow, stageId);
  }

  async next(core: CoreHandle, deliveryId: string): Promise<StageAdvanceResult> {
    ensureValidId(deliveryId, 'Delivery ID');

    return core.locks.withLock(`delivery:${deliveryId}`, async () => {
      const delivery = await this.getActiveDelivery(core, deliveryId);
      const workflow = await this.readWorkflow(core, deliveryId);
      const activeIndex = workflow.stages.findIndex((stage) => stage.status === 'active');
      if (activeIndex < 0) {
        throw new EngineError(
          'STAGE_NOT_ACTIVE',
          `Stage workflow for delivery "${deliveryId}" has no active stage.`,
          'Run `umbraloom stage list`. If all stages are done, use `umbraloom stage reopen <stage-id>` to re-enter a stage.',
        );
      }

      const active = workflow.stages[activeIndex]!;
      const gate = await this.evaluateGate(core, delivery, workflow, active.id);
      if (!gate.ready) {
        throw new EngineError(
          'STAGE_GATE_BLOCKED',
          `Stage "${active.id}" cannot be completed yet.`,
          formatGateBlockers(gate),
        );
      }

      const stages: StageWorkflow['stages'] = workflow.stages.map((stage, index) => {
        if (index === activeIndex) {
          return { ...stage, status: 'done' };
        }
        if (index === activeIndex + 1) {
          return { ...stage, status: 'active' };
        }
        return stage;
      });
      const updated: StageWorkflow = { ...workflow, stages };
      await core.storage.write(stageWorkflowPath(deliveryId), stringifyYaml(updated));

      const current = stages.find((stage) => stage.status === 'active') ?? null;
      await this.options.events.append(core, {
        type: 'stage.completed',
        deliveryId,
        payload: {
          stageId: active.id,
          nextStageId: current?.id ?? null,
        },
      });

      return {
        workflow: updated,
        completedStageId: active.id,
        currentStageId: current?.id ?? null,
      };
    });
  }

  async reopen(core: CoreHandle, deliveryId: string, stageId: string): Promise<StageReopenResult> {
    ensureValidId(deliveryId, 'Delivery ID');
    ensureValidId(stageId, 'Stage ID');

    return core.locks.withLock(`delivery:${deliveryId}`, async () => {
      await this.getActiveDelivery(core, deliveryId);
      const workflow = await this.readWorkflow(core, deliveryId);
      const targetIndex = workflow.stages.findIndex((stage) => stage.id === stageId);
      if (targetIndex < 0) {
        throw new EngineError(
          'STAGE_NOT_FOUND',
          `Stage "${stageId}" was not found in delivery "${deliveryId}".`,
          'Run `umbraloom stage list` to see the available stages.',
        );
      }

      const target = workflow.stages[targetIndex]!;
      if (target.status === 'active') {
        return {
          workflow,
          stageId,
          resetStageIds: [],
          changed: false,
        };
      }

      const notDone = workflow.stages
        .slice(0, targetIndex)
        .filter((stage) => stage.status !== 'done')
        .map((stage) => stage.id);
      if (notDone.length > 0) {
        throw new EngineError(
          'STAGE_REENTRY_INVALID',
          `Stage "${stageId}" cannot be re-entered before earlier stages are done.`,
          `Finish or re-enter these earlier stages first: ${notDone.join(', ')}.`,
        );
      }

      const stages: StageWorkflow['stages'] = workflow.stages.map((stage, index) => {
        if (index === targetIndex) {
          return { ...stage, status: 'active' };
        }
        if (index > targetIndex) {
          return { ...stage, status: 'pending' };
        }
        return stage;
      });
      const updated: StageWorkflow = { ...workflow, stages };
      await core.storage.write(stageWorkflowPath(deliveryId), stringifyYaml(updated));

      const resetStageIds = stages.slice(targetIndex).map((stage) => stage.id);
      await this.options.events.append(core, {
        type: 'stage.reopened',
        deliveryId,
        payload: {
          stageId,
          resetStageIds,
        },
      });

      return {
        workflow: updated,
        stageId,
        resetStageIds,
        changed: true,
      };
    });
  }

  private async getActiveDelivery(core: CoreHandle, deliveryId: string): Promise<Delivery> {
    const delivery = await this.options.deliveries.get(core, deliveryId);
    if (delivery.status !== 'active') {
      throw new EngineError(
        'DELIVERY_NOT_ACTIVE',
        `Delivery "${delivery.id}" is ${delivery.status}; its stage workflow cannot be changed.`,
      );
    }
    return delivery;
  }

  private async readWorkflow(core: CoreHandle, deliveryId: string): Promise<StageWorkflow> {
    const content = await core.storage.read(stageWorkflowPath(deliveryId));
    if (content === null) {
      return defaultStageWorkflow(deliveryId);
    }

    const workflow = parseYamlWithSchema(
      content,
      stageWorkflowSchema,
      `Stage workflow for delivery "${deliveryId}"`,
      'STAGE_INVALID',
    );
    if (workflow.deliveryId !== deliveryId) {
      throw new EngineError(
        'STAGE_INVALID',
        `Stage workflow for delivery "${deliveryId}" declares a different delivery ID "${workflow.deliveryId}".`,
      );
    }
    return workflow;
  }

  private async evaluateGate(
    core: CoreHandle,
    delivery: Delivery,
    workflow: StageWorkflow,
    stageId: string,
  ): Promise<StageGateResult> {
    const stageIndex = workflow.stages.findIndex((stage) => stage.id === stageId);
    if (stageIndex < 0) {
      throw new EngineError(
        'STAGE_NOT_FOUND',
        `Stage "${stageId}" was not found in delivery "${delivery.id}".`,
        'Run `umbraloom stage list` to see the available stages.',
      );
    }
    const stage = workflow.stages[stageIndex]!;

    const previousStageIdsNotDone = workflow.stages
      .slice(0, stageIndex)
      .filter((item) => item.status !== 'done')
      .map((item) => item.id);

    const requiredKinds = new Set(stage.specKinds);
    const specs = (await this.options.specs.list(core)).filter(
      (spec) => requiredKinds.has(spec.kind) && scopeBelongsToDelivery(spec.scope, delivery),
    );
    const specIds = specs.map((spec) => spec.id).sort();
    const relevantSpecIds = new Set(specIds);
    const availableKinds = new Set(specs.map((spec) => spec.kind));
    const missingSpecKinds =
      stage.specKindMode === 'all'
        ? stage.specKinds.filter((kind) => !availableKinds.has(kind))
        : stage.specKinds.every((kind) => !availableKinds.has(kind))
          ? [...stage.specKinds]
          : [];

    const changes = await this.options.changes.list(core, { deliveryId: delivery.id });
    const openChangeIds = changes
      .filter((change) => change.status !== 'merged')
      .filter((change) =>
        change.targets.some((target) => {
          if (relevantSpecIds.has(target.specId)) {
            return true;
          }
          return (
            target.action === 'add' &&
            requiredKinds.has(target.kind) &&
            scopeBelongsToDelivery(target.scope, delivery)
          );
        }),
      )
      .map((change) => change.id)
      .sort();

    return {
      stageId,
      specKinds: [...stage.specKinds],
      specKindMode: stage.specKindMode,
      ready:
        previousStageIdsNotDone.length === 0 &&
        missingSpecKinds.length === 0 &&
        openChangeIds.length === 0,
      specIds,
      missingSpecKinds,
      openChangeIds,
      previousStageIdsNotDone,
    };
  }
}

function scopeBelongsToDelivery(scope: SpecScope, delivery: Delivery): boolean {
  return scope.type === 'delivery'
    ? scope.deliveryId === delivery.id
    : delivery.projectIds.includes(scope.projectId);
}

function formatGateBlockers(gate: StageGateResult): string {
  const blockers: string[] = [];
  if (gate.previousStageIdsNotDone.length > 0) {
    blockers.push(`Earlier stages are not done: ${gate.previousStageIdsNotDone.join(', ')}.`);
  }
  if (gate.missingSpecKinds.length > 0) {
    const kinds = gate.missingSpecKinds.map((kind) => `"${kind}"`).join(', ');
    blockers.push(
      gate.specKindMode === 'all'
        ? `Missing specs for required kinds: ${kinds}.`
        : `No spec exists for any required kind: ${kinds}.`,
    );
  }
  if (gate.openChangeIds.length > 0) {
    blockers.push(`Open changes target this stage's specs: ${gate.openChangeIds.join(', ')}.`);
  }
  return blockers.length > 0 ? blockers.join(' ') : 'The stage gate is not ready.';
}
