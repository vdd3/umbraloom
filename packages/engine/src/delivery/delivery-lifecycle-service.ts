/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ChangeService } from '../change/change-service';
import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import { ensureValidId } from '../ids';
import type { SpecStore } from '../spec/spec-store';
import type { StageWorkflowService } from '../stage/stage-workflow-service';
import type { TaskService } from '../task/task-service';
import type { Task } from '../task/task-schema';
import type { Delivery } from './delivery-schema';
import type { DeliveryRegistry } from './delivery-registry';

export interface DeliveryLifecycleServiceOptions {
  deliveries: DeliveryRegistry;
  stages: StageWorkflowService;
  specs: SpecStore;
  changes: ChangeService;
  tasks: TaskService;
  events: EventLog;
  clock: Clock;
}

export interface AddProjectResult {
  delivery: Delivery;
  tasks: Task[];
}

export class DeliveryLifecycleService {
  constructor(private readonly options: DeliveryLifecycleServiceOptions) {}

  async addProject(
    core: CoreHandle,
    deliveryId: string,
    projectId: string,
  ): Promise<AddProjectResult> {
    ensureValidId(deliveryId, 'Delivery ID');
    ensureValidId(projectId, 'Project ID');

    return core.locks.withLock(`delivery:${deliveryId}`, async () => {
      const before = await this.options.deliveries.get(core, deliveryId);
      if (before.status !== 'active') {
        throw new EngineError(
          'DELIVERY_NOT_ACTIVE',
          `Delivery "${before.id}" is ${before.status}; projects cannot be added.`,
        );
      }
      if (before.projectIds.includes(projectId)) {
        return { delivery: before, tasks: [] };
      }

      const delivery = await this.options.deliveries.addProject(core, deliveryId, projectId);
      const workflow = await this.options.stages.get(core, deliveryId);
      const activeIndex = workflow.stages.findIndex((stage) => stage.status === 'active');
      const targetIndex = activeIndex >= 0 ? activeIndex : workflow.stages.length - 1;
      const currentStageId =
        activeIndex >= 0 ? workflow.stages[activeIndex]!.id : (workflow.stages.at(-1)?.id ?? null);
      const projectSpecs = await this.options.specs.list(core, {
        scopeType: 'project',
        projectId,
      });
      const availableKinds = new Set(projectSpecs.map((spec) => spec.kind));
      const tasks: Task[] = [];

      for (const stage of workflow.stages.slice(0, targetIndex + 1)) {
        if (stage.specKindMode === 'all') {
          for (const kind of stage.specKinds) {
            if (availableKinds.has(kind)) {
              continue;
            }
            tasks.push(
              await this.options.tasks.create(core, {
                deliveryId,
                projectId,
                kind: 'project-onboarding',
                title: `Onboarding ${projectId}: provide "${kind}" for stage "${stage.id}"`,
                description: `Project "${projectId}" joined delivery "${deliveryId}" during stage "${currentStageId ?? 'completed'}". Create a proposal from the Core sources and stage specs, apply it, and verify it.`,
                stageId: stage.id,
                specKinds: [kind],
                specKindMode: 'all',
              }),
            );
          }
          continue;
        }

        const hasAny = stage.specKinds.some((kind) => availableKinds.has(kind));
        if (!hasAny) {
          tasks.push(
            await this.options.tasks.create(core, {
              deliveryId,
              projectId,
              kind: 'project-onboarding',
              title: `Onboarding ${projectId}: provide one of ${stage.specKinds.join(', ')} for stage "${stage.id}"`,
              description: `Project "${projectId}" joined delivery "${deliveryId}" during stage "${currentStageId ?? 'completed'}". Create a proposal from the Core sources and stage specs, apply it, and verify it.`,
              stageId: stage.id,
              specKinds: [...stage.specKinds],
              specKindMode: 'any',
            }),
          );
        }
      }

      if (tasks.length > 0) {
        await this.options.events.append(core, {
          type: 'delivery.project-onboarded',
          deliveryId,
          payload: {
            projectId,
            stageId: currentStageId,
            taskIds: tasks.map((task) => task.id),
          },
        });
      }

      return { delivery, tasks };
    });
  }

  async archive(core: CoreHandle, deliveryId: string, note?: string): Promise<Delivery> {
    ensureValidId(deliveryId, 'Delivery ID');

    return core.locks.withLock(`delivery:${deliveryId}`, async () => {
      const delivery = await this.options.deliveries.get(core, deliveryId);
      if (delivery.status === 'archived') {
        return delivery;
      }

      const workflow = await this.options.stages.get(core, deliveryId);
      const unfinishedStages = workflow.stages
        .filter((stage) => stage.status !== 'done')
        .map((stage) => stage.id);
      if (unfinishedStages.length > 0) {
        throw new EngineError(
          'DELIVERY_INCOMPLETE',
          `Delivery "${deliveryId}" still has unfinished stages: ${unfinishedStages.join(', ')}.`,
          'Finish all stages with `umbraloom stage next` before archiving the delivery.',
        );
      }

      const openChanges = (await this.options.changes.list(core, { deliveryId }))
        .filter((change) => change.status !== 'merged')
        .map((change) => change.id);
      if (openChanges.length > 0) {
        throw new EngineError(
          'DELIVERY_INCOMPLETE',
          `Delivery "${deliveryId}" still has unmerged changes: ${openChanges.join(', ')}.`,
          'Apply and verify those changes before archiving the delivery.',
        );
      }

      const openTasks = (await this.options.tasks.list(core, { deliveryId, status: 'open' })).map(
        (task) => task.id,
      );
      if (openTasks.length > 0) {
        throw new EngineError(
          'DELIVERY_INCOMPLETE',
          `Delivery "${deliveryId}" still has open tasks: ${openTasks.join(', ')}.`,
          'Complete or cancel remaining tasks before archiving the delivery.',
        );
      }

      return this.options.deliveries.archive(core, deliveryId, note);
    });
  }
}
