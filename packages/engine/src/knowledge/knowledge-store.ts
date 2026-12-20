/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import type { IdGenerator } from '../id-generator';
import { ensureValidId } from '../ids';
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
  kind?: string | undefined;
}

export class KnowledgeStore {
  constructor(
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly events?: EventLog,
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
        businessRuleId: input.businessRuleId ?? null,
        sourceEventIds: [...(input.sourceEventIds ?? [])],
        createdAt: now,
        updatedAt: now,
      };

      await core.storage.write(this.pathFor(entry.id), stringifyYaml(entry));
      await this.events?.append(core, {
        type: 'knowledge.added',
        deliveryId: entry.deliveryId ?? undefined,
        payload: {
          knowledgeId: entry.id,
          kind: entry.kind,
          status: entry.status,
        },
      });
      return entry;
    });
  }

  async setStatus(core: CoreHandle, id: string, status: KnowledgeStatus): Promise<KnowledgeEntry> {
    ensureValidId(id, 'Knowledge ID');
    return core.locks.withLock('knowledge', async () => {
      const current = await this.get(core, id);
      if (current.status === status) {
        return current;
      }

      const updated: KnowledgeEntry = {
        ...current,
        status,
        updatedAt: this.clock.now().toISOString(),
      };
      await core.storage.write(this.pathFor(updated.id), stringifyYaml(updated));
      await this.events?.append(core, {
        type: 'knowledge.status-changed',
        deliveryId: updated.deliveryId ?? undefined,
        payload: {
          knowledgeId: updated.id,
          from: current.status,
          to: updated.status,
        },
      });
      return updated;
    });
  }

  async upsertBusinessSummary(
    core: CoreHandle,
    input: { ruleId: string; title: string; content: string },
  ): Promise<KnowledgeEntry> {
    return core.locks.withLock('knowledge', async () => {
      const now = this.clock.now().toISOString();
      const id = this.businessSummaryId(input.ruleId);
      const existing = await this.readExisting(core, id);
      const entry: KnowledgeEntry = {
        schemaVersion: 1,
        id,
        kind: 'business',
        title: input.title,
        content: input.content,
        status: 'confirmed',
        deliveryId: null,
        businessRuleId: input.ruleId,
        sourceEventIds: existing?.sourceEventIds ?? [],
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await core.storage.write(this.pathFor(id), stringifyYaml(entry));
      await this.events?.append(core, {
        type: existing ? 'knowledge.updated' : 'knowledge.added',
        payload: {
          knowledgeId: id,
          kind: entry.kind,
          status: entry.status,
          businessRuleId: input.ruleId,
        },
      });
      return entry;
    });
  }

  async supersedeBusinessSummary(core: CoreHandle, ruleId: string): Promise<void> {
    const id = this.businessSummaryId(ruleId);
    const existing = await this.readExisting(core, id);
    if (!existing || existing.status === 'superseded') {
      return;
    }
    await this.setStatus(core, id, 'superseded');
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
        (filter.deliveryId === undefined || knowledge.deliveryId === filter.deliveryId) &&
        (filter.kind === undefined || knowledge.kind === filter.kind)
      ) {
        result.push(knowledge);
      }
    }

    return result.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  private pathFor(id: string): string {
    return `knowledge/${id}.yaml`;
  }

  private businessSummaryId(ruleId: string): string {
    return `business-rule-${ruleId}`;
  }

  private async readExisting(core: CoreHandle, id: string): Promise<KnowledgeEntry | null> {
    const content = await core.storage.read(this.pathFor(id));
    if (content === null) {
      return null;
    }
    return parseYamlWithSchema(
      content,
      knowledgeEntrySchema,
      `Knowledge entry "${id}"`,
      'KNOWLEDGE_INVALID',
    );
  }
}
