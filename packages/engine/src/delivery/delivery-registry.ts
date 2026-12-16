/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import { ensureValidId, nextAvailableId, slugify } from '../ids';
import { ensureValidModuleVersion } from '../module/module-schema';
import { projectRecordPath, projectRecordSchema } from '../project/project-schema';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  deliveryPath,
  deliverySchema,
  type CreateDeliveryInput,
  type Delivery,
} from './delivery-schema';

export interface DeliveryRegistryOptions {
  clock: Clock;
  events: EventLog;
}

export interface ListDeliveriesFilter {
  projectId?: string | undefined;
  includeArchived?: boolean | undefined;
}

export class DeliveryRegistry {
  constructor(private readonly options: DeliveryRegistryOptions) {}

  async create(core: CoreHandle, input: CreateDeliveryInput): Promise<Delivery> {
    const name = input.name.trim();
    if (!name) {
      throw new EngineError('INVALID_INPUT', 'Delivery name must not be empty.');
    }

    const projectIds = input.projectIds.map((projectId) =>
      ensureValidId(projectId.trim(), 'Project ID'),
    );
    if (projectIds.length === 0) {
      throw new EngineError(
        'DELIVERY_INVALID',
        'A delivery must include at least one project.',
        'Pass one or more project IDs with --projects.',
      );
    }
    if (projectIds.some((projectId) => !projectId)) {
      throw new EngineError('DELIVERY_INVALID', 'Project IDs must not be empty.');
    }
    if (new Set(projectIds).size !== projectIds.length) {
      throw new EngineError(
        'DELIVERY_INVALID',
        'A delivery cannot include the same project twice.',
      );
    }

    const normalizedProjectIds = [...new Set(projectIds)];
    await this.ensureProjectsExist(core, normalizedProjectIds);

    const explicitId = input.id ? ensureValidId(input.id, 'Delivery ID') : null;

    return core.locks.withLock('deliveries', async () => {
      const usedIds = new Set((await core.storage.list('deliveries')).map((entry) => entry.name));
      let deliveryId: string;

      if (explicitId) {
        if (usedIds.has(explicitId)) {
          throw new EngineError(
            'DELIVERY_ID_CONFLICT',
            `Delivery ID "${explicitId}" already exists in Core "${core.manifest.id}".`,
            'Use a different --id.',
          );
        }
        deliveryId = explicitId;
      } else {
        deliveryId = nextAvailableId(slugify(name, 'delivery'), usedIds);
      }

      const now = this.options.clock.now().toISOString();
      const delivery: Delivery = {
        schemaVersion: 1,
        id: deliveryId,
        name,
        projectIds: normalizedProjectIds,
        status: 'active',
        archiveNote: '',
        createdAt: now,
        updatedAt: now,
        moduleVersions: {},
      };

      await core.storage.write(deliveryPath(deliveryId), stringifyYaml(delivery));
      await this.options.events.append(core, {
        type: 'delivery.created',
        deliveryId,
        payload: { name, projectIds: normalizedProjectIds },
      });

      return delivery;
    });
  }

  async get(core: CoreHandle, deliveryId: string): Promise<Delivery> {
    ensureValidId(deliveryId, 'Delivery ID');
    const content = await core.storage.read(deliveryPath(deliveryId));
    if (content === null) {
      throw new EngineError(
        'DELIVERY_NOT_FOUND',
        `Delivery "${deliveryId}" was not found in Core "${core.manifest.id}".`,
        'Run `umbraloom delivery list` to see available deliveries.',
      );
    }

    const delivery = parseYamlWithSchema(
      content,
      deliverySchema,
      `Delivery "${deliveryId}"`,
      'DELIVERY_INVALID',
    );
    if (delivery.id !== deliveryId) {
      throw new EngineError(
        'DELIVERY_INVALID',
        `Delivery record "${deliveryId}" declares a different ID "${delivery.id}".`,
      );
    }

    return delivery;
  }

  async list(core: CoreHandle, filter: ListDeliveriesFilter = {}): Promise<Delivery[]> {
    const entries = await core.storage.list('deliveries');
    const deliveries: Delivery[] = [];

    for (const entry of entries) {
      if (entry.type !== 'directory') {
        continue;
      }
      const delivery = await this.get(core, entry.name);
      if (!filter.includeArchived && delivery.status === 'archived') {
        continue;
      }
      if (filter.projectId && !delivery.projectIds.includes(filter.projectId)) {
        continue;
      }
      deliveries.push(delivery);
    }

    return deliveries.sort(
      (left, right) =>
        right.updatedAt.localeCompare(left.updatedAt) || left.id.localeCompare(right.id),
    );
  }

  async addProject(core: CoreHandle, deliveryId: string, projectId: string): Promise<Delivery> {
    ensureValidId(deliveryId, 'Delivery ID');
    ensureValidId(projectId, 'Project ID');
    await this.ensureProjectsExist(core, [projectId]);

    return core.locks.withLock('deliveries', async () => {
      const current = await this.get(core, deliveryId);
      if (current.status !== 'active') {
        throw new EngineError(
          'DELIVERY_NOT_ACTIVE',
          `Delivery "${current.id}" is ${current.status}; projects cannot be added.`,
        );
      }
      if (current.projectIds.includes(projectId)) {
        return current;
      }

      const updated: Delivery = {
        ...current,
        projectIds: [...current.projectIds, projectId],
        updatedAt: this.options.clock.now().toISOString(),
      };
      await core.storage.write(deliveryPath(deliveryId), stringifyYaml(updated));
      await this.options.events.append(core, {
        type: 'delivery.project-added',
        deliveryId,
        payload: { projectId, projectIds: updated.projectIds },
      });
      return updated;
    });
  }

  async archive(core: CoreHandle, deliveryId: string, note?: string): Promise<Delivery> {
    return core.locks.withLock('deliveries', async () => {
      const current = await this.get(core, deliveryId);
      if (current.status === 'archived') {
        return current;
      }

      const archived: Delivery = {
        ...current,
        status: 'archived',
        archiveNote: note?.trim() ?? '',
        updatedAt: this.options.clock.now().toISOString(),
      };
      await core.storage.write(deliveryPath(deliveryId), stringifyYaml(archived));
      await this.options.events.append(core, {
        type: 'delivery.archived',
        deliveryId,
        payload: { archiveNote: archived.archiveNote },
      });

      return archived;
    });
  }

  async pinModule(
    core: CoreHandle,
    deliveryId: string,
    moduleId: string,
    version: string,
  ): Promise<Delivery> {
    ensureValidId(moduleId, 'Module ID');
    ensureValidModuleVersion(version);

    return core.locks.withLock('deliveries', async () => {
      const current = await this.get(core, deliveryId);
      const previousVersion = current.moduleVersions[moduleId] ?? null;
      if (previousVersion === version) {
        return current;
      }

      const moduleVersions = this.sortModuleVersions({
        ...current.moduleVersions,
        [moduleId]: version,
      });
      const updated: Delivery = {
        ...current,
        moduleVersions,
        updatedAt: this.options.clock.now().toISOString(),
      };
      await core.storage.write(deliveryPath(deliveryId), stringifyYaml(updated));
      await this.options.events.append(core, {
        type: 'delivery.module-pinned',
        deliveryId,
        payload: { moduleId, version, previousVersion },
      });

      return updated;
    });
  }

  async unpinModule(core: CoreHandle, deliveryId: string, moduleId: string): Promise<Delivery> {
    ensureValidId(moduleId, 'Module ID');

    return core.locks.withLock('deliveries', async () => {
      const current = await this.get(core, deliveryId);
      const pinnedVersion = current.moduleVersions[moduleId];
      if (pinnedVersion === undefined) {
        return current;
      }

      const moduleVersions = { ...current.moduleVersions };
      delete moduleVersions[moduleId];
      const updated: Delivery = {
        ...current,
        moduleVersions: this.sortModuleVersions(moduleVersions),
        updatedAt: this.options.clock.now().toISOString(),
      };
      await core.storage.write(deliveryPath(deliveryId), stringifyYaml(updated));
      await this.options.events.append(core, {
        type: 'delivery.module-unpinned',
        deliveryId,
        payload: { moduleId, version: pinnedVersion },
      });

      return updated;
    });
  }

  private async ensureProjectsExist(
    core: CoreHandle,
    projectIds: readonly string[],
  ): Promise<void> {
    for (const projectId of projectIds) {
      const content = await core.storage.read(projectRecordPath(projectId));
      if (content === null) {
        throw this.projectMissing(projectId);
      }

      const project = parseYamlWithSchema(
        content,
        projectRecordSchema,
        `Project "${projectId}"`,
        'PROJECT_INVALID',
      );
      if (project.id !== projectId) {
        throw new EngineError(
          'PROJECT_INVALID',
          `Project record "${projectId}" declares a different ID "${project.id}".`,
        );
      }
    }
  }

  private projectMissing(projectId: string): EngineError {
    return new EngineError(
      'PROJECT_NOT_FOUND',
      `Project "${projectId}" is not registered in the Core.`,
      'Run `umbraloom project add` in that project, or use `umbraloom project list` to see registered projects.',
    );
  }

  private sortModuleVersions(versions: Record<string, string>): Record<string, string> {
    return Object.fromEntries(
      Object.entries(versions).sort(([left], [right]) => left.localeCompare(right)),
    );
  }
}
