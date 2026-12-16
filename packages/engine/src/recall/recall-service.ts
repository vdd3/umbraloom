/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CoreHandle } from '../core/core-registry';
import type { DeliveryRegistry } from '../delivery/delivery-registry';
import { EngineError } from '../errors';
import type { KnowledgeStore } from '../knowledge/knowledge-store';
import type { SourceService } from '../source/source-service';
import type { SourceScope } from '../source/source-schema';
import type { SpecStore } from '../spec/spec-store';
import type { SpecScope } from '../spec/spec-schema';

export interface RecallServiceOptions {
  deliveries: DeliveryRegistry;
  specs: SpecStore;
  sources: SourceService;
  knowledge: KnowledgeStore;
}

export interface RecallOptions {
  includeActive?: boolean | undefined;
  includeCandidates?: boolean | undefined;
  limit?: number | undefined;
}

export type RecallHitType = 'delivery' | 'spec' | 'source' | 'knowledge';

export interface RecallHit {
  type: RecallHitType;
  id: string;
  title: string;
  summary: string;
  detail: string;
  deliveryId: string | null;
  score: number;
}

export interface RecallResult {
  query: string;
  includeActive: boolean;
  includeCandidates: boolean;
  hits: RecallHit[];
}

export class RecallService {
  constructor(private readonly options: RecallServiceOptions) {}

  async recall(
    core: CoreHandle,
    query: string,
    options: RecallOptions = {},
  ): Promise<RecallResult> {
    const trimmedQuery = query.trim();
    const terms = [...new Set(trimmedQuery.toLowerCase().split(/\s+/u).filter(Boolean))];
    if (terms.length === 0) {
      throw new EngineError('INVALID_INPUT', 'Recall query must not be empty.');
    }

    const includeActive = options.includeActive ?? false;
    const includeCandidates = options.includeCandidates ?? false;
    const limit = options.limit ?? 20;
    if (!Number.isInteger(limit) || limit < 1) {
      throw new EngineError('INVALID_INPUT', 'Recall limit must be a positive integer.');
    }

    const allDeliveries = await this.options.deliveries.list(core, { includeArchived: true });
    const targetDeliveries = allDeliveries.filter(
      (delivery) => includeActive || delivery.status === 'archived',
    );
    const targetDeliveryIds = new Set(targetDeliveries.map((delivery) => delivery.id));
    const targetProjectIds = new Set(targetDeliveries.flatMap((delivery) => delivery.projectIds));
    const hits: RecallHit[] = [];

    for (const delivery of targetDeliveries) {
      const body = [delivery.archiveNote, delivery.projectIds.join(' ')].filter(Boolean).join('\n');
      this.addHit(hits, terms, {
        type: 'delivery',
        id: delivery.id,
        title: delivery.name,
        body,
        detail: delivery.status,
        deliveryId: delivery.id,
      });
    }

    for (const spec of await this.options.specs.list(core)) {
      if (!scopeMatchesTarget(spec.scope, targetDeliveryIds, targetProjectIds)) {
        continue;
      }
      const document = await this.options.specs.get(core, spec.id);
      this.addHit(hits, terms, {
        type: 'spec',
        id: spec.id,
        title: spec.title,
        body: document.version.content,
        detail: `${spec.kind}; ${formatScope(spec.scope)}`,
        deliveryId: spec.scope.type === 'delivery' ? spec.scope.deliveryId : null,
      });
    }

    for (const source of await this.options.sources.list(core)) {
      if (!sourceScopeMatchesTarget(source.scope, targetDeliveryIds, targetProjectIds)) {
        continue;
      }
      const snapshot =
        source.currentVersion > 0
          ? await this.options.sources.getSnapshot(core, source.id, source.currentVersion)
          : null;
      const body = [
        source.description,
        source.accessHint,
        source.locator,
        JSON.stringify(source.metadata),
        snapshot?.content ?? '',
      ]
        .filter(Boolean)
        .join('\n');
      this.addHit(hits, terms, {
        type: 'source',
        id: source.id,
        title: source.title,
        body,
        detail: `${source.provider}/${source.kind}; ${formatSourceScope(source.scope)}`,
        deliveryId: source.scope.type === 'delivery' ? source.scope.deliveryId : null,
      });
    }

    const knowledge = await this.options.knowledge.list(core);
    for (const entry of knowledge) {
      if (entry.status === 'superseded') {
        continue;
      }
      if (!includeCandidates && entry.status !== 'confirmed') {
        continue;
      }
      if (entry.deliveryId !== null && !targetDeliveryIds.has(entry.deliveryId)) {
        continue;
      }
      this.addHit(hits, terms, {
        type: 'knowledge',
        id: entry.id,
        title: entry.title,
        body: entry.content,
        detail: `${entry.kind}; ${entry.status}`,
        deliveryId: entry.deliveryId,
      });
    }

    hits.sort(
      (left, right) =>
        right.score - left.score ||
        left.title.localeCompare(right.title) ||
        left.id.localeCompare(right.id),
    );
    return {
      query: trimmedQuery,
      includeActive,
      includeCandidates,
      hits: hits.slice(0, limit),
    };
  }

  private addHit(
    hits: RecallHit[],
    terms: readonly string[],
    candidate: {
      type: RecallHitType;
      id: string;
      title: string;
      body: string;
      detail: string;
      deliveryId: string | null;
    },
  ): void {
    const score = scoreTerms(terms, candidate.title, candidate.id, candidate.body);
    if (score === 0) {
      return;
    }
    hits.push({
      type: candidate.type,
      id: candidate.id,
      title: candidate.title,
      summary: excerpt(candidate.body, terms),
      detail: candidate.detail,
      deliveryId: candidate.deliveryId,
      score,
    });
  }
}

function scoreTerms(terms: readonly string[], title: string, id: string, body: string): number {
  const normalizedTitle = title.toLowerCase();
  const normalizedId = id.toLowerCase();
  const normalizedBody = body.toLowerCase();
  let score = 0;
  for (const term of terms) {
    score += countOccurrences(normalizedTitle, term) * 3;
    score += countOccurrences(normalizedId, term) * 2;
    score += countOccurrences(normalizedBody, term);
  }
  return score;
}

function countOccurrences(text: string, term: string): number {
  if (!term) {
    return 0;
  }
  let count = 0;
  let start = 0;
  while (start <= text.length) {
    const index = text.indexOf(term, start);
    if (index < 0) {
      break;
    }
    count += 1;
    start = index + term.length;
  }
  return count;
}

function excerpt(body: string, terms: readonly string[], maxLength = 220): string {
  const normalized = body.replace(/\s+/gu, ' ').trim();
  if (!normalized) {
    return '';
  }
  const lower = normalized.toLowerCase();
  let firstIndex = -1;
  for (const term of terms) {
    const index = lower.indexOf(term);
    if (index >= 0 && (firstIndex < 0 || index < firstIndex)) {
      firstIndex = index;
    }
  }
  const start = firstIndex > 60 ? firstIndex - 60 : 0;
  const end = Math.min(normalized.length, start + maxLength);
  return `${start > 0 ? '...' : ''}${normalized.slice(start, end)}${end < normalized.length ? '...' : ''}`;
}

function scopeMatchesTarget(
  scope: SpecScope,
  deliveryIds: ReadonlySet<string>,
  projectIds: ReadonlySet<string>,
): boolean {
  return scope.type === 'delivery'
    ? deliveryIds.has(scope.deliveryId)
    : projectIds.has(scope.projectId);
}

function sourceScopeMatchesTarget(
  scope: SourceScope,
  deliveryIds: ReadonlySet<string>,
  projectIds: ReadonlySet<string>,
): boolean {
  if (scope.type === 'core') {
    return true;
  }
  return scope.type === 'delivery'
    ? deliveryIds.has(scope.deliveryId)
    : projectIds.has(scope.projectId);
}

function formatScope(scope: SpecScope): string {
  return scope.type === 'delivery' ? `delivery ${scope.deliveryId}` : `project ${scope.projectId}`;
}

function formatSourceScope(scope: SourceScope): string {
  if (scope.type === 'core') {
    return 'core';
  }
  return scope.type === 'delivery' ? `delivery ${scope.deliveryId}` : `project ${scope.projectId}`;
}
