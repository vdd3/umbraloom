/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createHash } from 'node:crypto';
import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import type { DeliveryRegistry } from '../delivery/delivery-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import { ensureValidId, nextAvailableId, slugify } from '../ids';
import { projectRecordPath, projectRecordSchema } from '../project/project-schema';
import type { TraceStore } from '../traces/trace-store';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  sourcePath,
  sourceSchema,
  sourceScopeSchema,
  sourceSnapshotPath,
  sourceSnapshotSchema,
  type CaptureSourceInput,
  type CreateSourceInput,
  type Source,
  type SourceScope,
  type SourceSnapshot,
} from './source-schema';

export interface SourceServiceOptions {
  deliveries: DeliveryRegistry;
  events: EventLog;
  traces: TraceStore;
  clock: Clock;
}

export interface ListSourcesFilter {
  scopeType?: SourceScope['type'] | undefined;
  deliveryId?: string | undefined;
  projectId?: string | undefined;
  kind?: string | undefined;
  provider?: string | undefined;
}

export function sourceContentHash(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

export class SourceService {
  constructor(private readonly options: SourceServiceOptions) {}

  async create(core: CoreHandle, input: CreateSourceInput): Promise<Source> {
    const title = input.title.trim();
    const locator = input.locator.trim();
    const kind = input.kind.trim();
    const provider = input.provider.trim();
    if (!title) {
      throw new EngineError('SOURCE_INVALID', 'Source title must not be empty.');
    }
    if (!locator) {
      throw new EngineError('SOURCE_INVALID', 'Source locator must not be empty.');
    }
    if (!kind) {
      throw new EngineError('SOURCE_INVALID', 'Source kind must not be empty.');
    }
    if (!provider) {
      throw new EngineError('SOURCE_INVALID', 'Source provider must not be empty.');
    }

    const parsedScope = sourceScopeSchema.safeParse(input.scope);
    if (!parsedScope.success) {
      throw new EngineError('SOURCE_INVALID', 'Source scope is invalid.');
    }
    const scope = parsedScope.data;
    await this.validateScopeForMutation(core, scope);

    const explicitId = input.id ? ensureValidId(input.id, 'Source ID') : null;

    return core.locks.withLock('sources', async () => {
      const usedIds = new Set(
        (await core.storage.list('sources'))
          .filter((entry) => entry.type === 'directory')
          .map((entry) => entry.name),
      );
      let sourceId: string;
      if (explicitId) {
        if (usedIds.has(explicitId)) {
          throw new EngineError(
            'SOURCE_ID_CONFLICT',
            `Source ID "${explicitId}" already exists in Core "${core.manifest.id}".`,
            'Use a different --id.',
          );
        }
        sourceId = explicitId;
      } else {
        sourceId = nextAvailableId(slugify(title, 'source'), usedIds);
      }

      const now = this.options.clock.now().toISOString();
      const source: Source = {
        schemaVersion: 1,
        id: sourceId,
        title,
        description: input.description?.trim() ?? '',
        kind,
        provider,
        locator,
        accessHint: input.accessHint?.trim() ?? '',
        scope,
        metadata: input.metadata ?? {},
        currentVersion: 0,
        createdAt: now,
        updatedAt: now,
      };
      await core.storage.write(sourcePath(sourceId), stringifyYaml(source));

      const deliveryId = scope.type === 'delivery' ? scope.deliveryId : undefined;
      await this.options.events.append(core, {
        type: 'source.created',
        deliveryId,
        payload: {
          sourceId,
          kind,
          provider,
          locator,
          scope,
        },
      });
      if (scope.type !== 'core') {
        await this.options.traces.append(core, [
          {
            from: { kind: 'source', id: source.id },
            relation: 'scoped-to',
            to:
              scope.type === 'delivery'
                ? { kind: 'delivery', id: scope.deliveryId }
                : { kind: 'project', id: scope.projectId },
          },
        ]);
      }

      return source;
    });
  }

  async get(core: CoreHandle, sourceId: string): Promise<Source> {
    ensureValidId(sourceId, 'Source ID');
    const content = await core.storage.read(sourcePath(sourceId));
    if (content === null) {
      throw new EngineError(
        'SOURCE_NOT_FOUND',
        `Source "${sourceId}" was not found in Core "${core.manifest.id}".`,
        'Run `umbraloom source list` to see sources.',
      );
    }
    const source = parseYamlWithSchema(
      content,
      sourceSchema,
      `Source "${sourceId}"`,
      'SOURCE_INVALID',
    );
    if (source.id !== sourceId) {
      throw new EngineError(
        'SOURCE_INVALID',
        `Source record "${sourceId}" declares a different ID "${source.id}".`,
      );
    }
    return source;
  }

  async list(core: CoreHandle, filter: ListSourcesFilter = {}): Promise<Source[]> {
    const entries = await core.storage.list('sources');
    const sources: Source[] = [];
    for (const entry of entries) {
      if (entry.type !== 'directory') {
        continue;
      }
      const source = await this.get(core, entry.name);
      if (filter.scopeType && source.scope.type !== filter.scopeType) {
        continue;
      }
      if (
        filter.deliveryId &&
        !(source.scope.type === 'delivery' && source.scope.deliveryId === filter.deliveryId)
      ) {
        continue;
      }
      if (
        filter.projectId &&
        !(source.scope.type === 'project' && source.scope.projectId === filter.projectId)
      ) {
        continue;
      }
      if (filter.kind && source.kind !== filter.kind) {
        continue;
      }
      if (filter.provider && source.provider !== filter.provider) {
        continue;
      }
      sources.push(source);
    }
    return sources.sort(
      (left, right) =>
        right.updatedAt.localeCompare(left.updatedAt) || left.id.localeCompare(right.id),
    );
  }

  async listForDelivery(core: CoreHandle, deliveryId: string): Promise<Source[]> {
    const delivery = await this.options.deliveries.get(core, deliveryId);
    return (await this.list(core)).filter((source) => {
      if (source.scope.type === 'core') {
        return true;
      }
      if (source.scope.type === 'delivery') {
        return source.scope.deliveryId === delivery.id;
      }
      return delivery.projectIds.includes(source.scope.projectId);
    });
  }

  async capture(
    core: CoreHandle,
    sourceId: string,
    input: CaptureSourceInput,
  ): Promise<SourceSnapshot> {
    ensureValidId(sourceId, 'Source ID');
    const content = input.content;
    if (typeof content !== 'string') {
      throw new EngineError('SOURCE_INVALID', 'Snapshot content must be text.');
    }

    return core.locks.withLock('sources', async () => {
      const source = await this.get(core, sourceId);
      await this.validateScopeForMutation(core, source.scope);
      const now = this.options.clock.now().toISOString();
      const version = source.currentVersion + 1;
      const snapshot: SourceSnapshot = {
        schemaVersion: 1,
        sourceId,
        version,
        title: input.title?.trim() || source.title,
        content,
        contentHash: sourceContentHash(content),
        mimeType: input.mimeType?.trim() || 'text/markdown',
        capturedAt: now,
        metadata: input.metadata ?? {},
      };
      await core.storage.write(sourceSnapshotPath(sourceId, version), stringifyYaml(snapshot));
      const updated: Source = {
        ...source,
        currentVersion: version,
        updatedAt: now,
      };
      await core.storage.write(sourcePath(sourceId), stringifyYaml(updated));
      await this.options.events.append(core, {
        type: 'source.snapshot-created',
        deliveryId: source.scope.type === 'delivery' ? source.scope.deliveryId : undefined,
        payload: {
          sourceId,
          version,
          contentHash: snapshot.contentHash,
          mimeType: snapshot.mimeType,
        },
      });
      return snapshot;
    });
  }

  async listSnapshots(core: CoreHandle, sourceId: string): Promise<SourceSnapshot[]> {
    const source = await this.get(core, sourceId);
    const snapshots: SourceSnapshot[] = [];
    for (let version = 1; version <= source.currentVersion; version += 1) {
      const snapshot = await this.getSnapshot(core, sourceId, version);
      if (snapshot) {
        snapshots.push(snapshot);
      }
    }
    return snapshots;
  }

  async getSnapshot(
    core: CoreHandle,
    sourceId: string,
    version?: number | undefined,
  ): Promise<SourceSnapshot | null> {
    const source = await this.get(core, sourceId);
    const targetVersion = version ?? source.currentVersion;
    if (targetVersion < 1 || targetVersion > source.currentVersion) {
      throw new EngineError(
        'SOURCE_VERSION_NOT_FOUND',
        `Source "${sourceId}" has no snapshot version ${targetVersion}.`,
      );
    }
    const content = await core.storage.read(sourceSnapshotPath(sourceId, targetVersion));
    if (content === null) {
      return null;
    }
    const snapshot = parseYamlWithSchema(
      content,
      sourceSnapshotSchema,
      `Source snapshot "${sourceId}" version ${targetVersion}`,
      'SOURCE_INVALID',
    );
    if (snapshot.sourceId !== sourceId || snapshot.version !== targetVersion) {
      throw new EngineError(
        'SOURCE_INVALID',
        `Snapshot file for source "${sourceId}" version ${targetVersion} does not match its path.`,
      );
    }
    return snapshot;
  }

  private async validateScopeForMutation(core: CoreHandle, scope: SourceScope): Promise<void> {
    if (scope.type === 'core') {
      return;
    }
    if (scope.type === 'delivery') {
      const delivery = await this.options.deliveries.get(core, scope.deliveryId);
      if (delivery.status !== 'active') {
        throw new EngineError(
          'DELIVERY_NOT_ACTIVE',
          `Delivery "${delivery.id}" is ${delivery.status}; its sources cannot be changed.`,
        );
      }
      return;
    }

    const projectContent = await core.storage.read(projectRecordPath(scope.projectId));
    if (projectContent === null) {
      throw new EngineError(
        'PROJECT_NOT_FOUND',
        `Project "${scope.projectId}" is not registered in the Core.`,
      );
    }
    const project = parseYamlWithSchema(
      projectContent,
      projectRecordSchema,
      `Project "${scope.projectId}"`,
      'PROJECT_INVALID',
    );
    if (project.id !== scope.projectId) {
      throw new EngineError(
        'PROJECT_INVALID',
        `Project record "${scope.projectId}" declares a different ID "${project.id}".`,
      );
    }
  }
}
