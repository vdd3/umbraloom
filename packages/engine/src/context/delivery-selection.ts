/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CoreHandle } from '../core/core-registry';
import type { Delivery } from '../delivery/delivery-schema';
import type { DeliveryRegistry } from '../delivery/delivery-registry';
import { EngineError } from '../errors';
import type { LocalContextStore } from './local-context-store';

export class DeliverySelectionService {
  constructor(
    private readonly deliveries: DeliveryRegistry,
    private readonly contextStore: LocalContextStore,
  ) {}

  async current(
    core: CoreHandle,
    projectId: string | null,
    branch: string | null = null,
  ): Promise<Delivery | null> {
    const deliveryId = await this.contextStore.getSelection(core.manifest.id, projectId, branch);
    if (deliveryId === null) {
      return null;
    }

    let delivery: Delivery;
    try {
      delivery = await this.deliveries.get(core, deliveryId);
    } catch (error) {
      if (error instanceof EngineError && error.code === 'DELIVERY_NOT_FOUND') {
        await this.contextStore.clearSelection(core.manifest.id, projectId, branch);
        return null;
      }
      throw error;
    }

    if (delivery.status !== 'active') {
      await this.contextStore.clearSelection(core.manifest.id, projectId, branch);
      return null;
    }
    if (projectId !== null && !delivery.projectIds.includes(projectId)) {
      await this.contextStore.clearSelection(core.manifest.id, projectId, branch);
      return null;
    }

    return delivery;
  }

  async use(
    core: CoreHandle,
    projectId: string | null,
    deliveryId: string,
    branch: string | null = null,
  ): Promise<Delivery> {
    const delivery = await this.deliveries.get(core, deliveryId);
    if (delivery.status !== 'active') {
      throw new EngineError(
        'DELIVERY_NOT_ACTIVE',
        `Delivery "${delivery.id}" is ${delivery.status} and cannot be selected.`,
      );
    }
    if (projectId !== null && !delivery.projectIds.includes(projectId)) {
      throw new EngineError(
        'DELIVERY_NOT_FOR_PROJECT',
        `Delivery "${delivery.id}" does not include project "${projectId}".`,
      );
    }

    await this.contextStore.setSelection(core.manifest.id, projectId, deliveryId, branch);
    return delivery;
  }

  async clear(
    core: CoreHandle,
    projectId: string | null,
    branch: string | null = null,
  ): Promise<void> {
    await this.contextStore.clearSelection(core.manifest.id, projectId, branch);
  }

  async forgetDelivery(deliveryId: string): Promise<void> {
    await this.contextStore.removeDelivery(deliveryId);
  }
}
