/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import { EngineError } from '../errors';
import type { IdGenerator } from '../id-generator';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  knowledgeEntrySchema,
  type AddKnowledgeInput,
  type KnowledgeEntry,
  type KnowledgeStatus,
} from './knowledge-schema';

export interface KnowledgeFilter {
  status?: KnowledgeStatus | undefined;
  deliveryId?: string | undefined;
}

export class KnowledgeStore {
  constructor(
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async add(core: CoreHandle, input: AddKnowledgeInput): Promise<KnowledgeEntry> {
    return core.locks.withLock('knowledge', async () => {
      const now = this.clock.now().toISOString();
      const entry: KnowledgeEntry = {
        schemaVersion: 1,
        id: `kn-${this.ids.next()}`,
        kind: input.kind,
        title: input.title,
        content: input.content,
        status: input.status ?? 'candidate',
        deliveryId: input.deliveryId ?? null,
        sourceEventIds: [...(input.sourceEventIds ?? [])],
        createdAt: now,
        updatedAt: now,
      };

      await core.storage.write(this.pathFor(entry.id), stringifyYaml(entry));
      return entry;
    });
  }

  async get(core: CoreHandle, id: string): Promise<KnowledgeEntry> {
    const content = await core.storage.read(this.pathFor(id));
    if (content === null) {
      throw new EngineError('KNOWLEDGE_NOT_FOUND', `Knowledge entry "${id}" was not found.`);
    }

    return parseYamlWithSchema(
      content,
      knowledgeEntrySchema,
      `Knowledge entry "${id}"`,
      'KNOWLEDGE_INVALID',
    );
  }

  async list(core: CoreHandle, filter: KnowledgeFilter = {}): Promise<KnowledgeEntry[]> {
    const entries = await core.storage.list('knowledge');
    const result: KnowledgeEntry[] = [];

    for (const entry of entries) {
      if (entry.type !== 'file' || !entry.name.endsWith('.yaml')) {
        continue;
      }
      const id = entry.name.slice(0, -'.yaml'.length);
      const knowledge = await this.get(core, id);
      if (
        (filter.status === undefined || knowledge.status === filter.status) &&
        (filter.deliveryId === undefined || knowledge.deliveryId === filter.deliveryId)
      ) {
        result.push(knowledge);
      }
    }

    return result.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  private pathFor(id: string): string {
    return `knowledge/${id}.yaml`;
  }
}
