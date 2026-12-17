/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CoreHandle } from '../core/core-registry';
import type { DeliveryRegistry } from '../delivery/delivery-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import { ensureValidId } from '../ids';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  defaultStageTemplate,
  stageTemplatePath,
  stageWorkflowFileSchema,
  type StagePlan,
  type StageTemplate,
} from './stage-schema';

export interface StageTemplateServiceOptions {
  deliveries: DeliveryRegistry;
  events: EventLog;
}

export class StageTemplateService {
  constructor(private readonly options: StageTemplateServiceOptions) {}

  async get(core: CoreHandle, deliveryId: string): Promise<StageTemplate> {
    ensureValidId(deliveryId, 'Delivery ID');
    await this.options.deliveries.get(core, deliveryId);
    return this.readTemplate(core, deliveryId);
  }

  async setPlan(core: CoreHandle, deliveryId: string, plan: StagePlan): Promise<StageTemplate> {
    ensureValidId(deliveryId, 'Delivery ID');
    return core.locks.withLock(`delivery:${deliveryId}`, async () => {
      const delivery = await this.options.deliveries.get(core, deliveryId);
      if (delivery.status !== 'active') {
        throw new EngineError(
          'DELIVERY_NOT_ACTIVE',
          `Delivery "${delivery.id}" is ${delivery.status}; its stage template cannot be changed.`,
        );
      }

      const template: StageTemplate = {
        schemaVersion: 3,
        deliveryId,
        stages: plan.stages.map((stage) => ({ ...stage, specKinds: [...stage.specKinds] })),
      };
      await core.storage.write(stageTemplatePath(deliveryId), stringifyYaml(template));
      await this.options.events.append(core, {
        type: 'stage.plan-set',
        deliveryId,
        payload: {
          stageIds: template.stages.map((stage) => stage.id),
        },
      });
      return template;
    });
  }

  private async readTemplate(core: CoreHandle, deliveryId: string): Promise<StageTemplate> {
    const content = await core.storage.read(stageTemplatePath(deliveryId));
    if (content === null) {
      return defaultStageTemplate(deliveryId);
    }

    const stored = parseYamlWithSchema(
      content,
      stageWorkflowFileSchema,
      `Stage template for delivery "${deliveryId}"`,
      'STAGE_INVALID',
    );
    if (stored.deliveryId !== deliveryId) {
      throw new EngineError(
        'STAGE_INVALID',
        `Stage template for delivery "${deliveryId}" declares a different delivery ID "${stored.deliveryId}".`,
      );
    }
    if (stored.schemaVersion === 3) {
      return stored;
    }

    return {
      schemaVersion: 3,
      deliveryId: stored.deliveryId,
      stages: stored.stages.map((stage) => ({
        id: stage.id,
        title: stage.title,
        description: stage.description,
        specKinds: [...stage.specKinds],
        specKindMode: stage.specKindMode,
      })),
    };
  }
}
