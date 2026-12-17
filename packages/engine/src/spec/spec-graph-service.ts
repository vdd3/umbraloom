/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createHash } from 'node:crypto';
import type { CoreHandle } from '../core/core-registry';
import type { DeliveryRegistry } from '../delivery/delivery-registry';
import { EngineError } from '../errors';
import { evidencePath, evidenceSchema, type Evidence } from '../evidence/evidence-schema';
import type { KnowledgeEntry } from '../knowledge/knowledge-schema';
import type { KnowledgeStore } from '../knowledge/knowledge-store';
import type { SourceService } from '../source/source-service';
import { parseYamlWithSchema } from '../yaml';
import type { SpecBasisInput, SpecBasisReference, SpecScope } from './spec-schema';
import type { SpecStore } from './spec-store';

export interface SpecGraphServiceOptions {
  specs: SpecStore;
  sources: SourceService;
  knowledge: KnowledgeStore;
  deliveries: DeliveryRegistry;
}

export interface SpecBasisStatus {
  readonly reference: SpecBasisReference;
  readonly stale: boolean;
  readonly reason: string | null;
  readonly currentVersion: number | null;
  readonly currentRevision: string | null;
}

export interface SpecFreshness {
  readonly specId: string;
  readonly title: string;
  readonly kind: string;
  readonly scope: SpecScope;
  readonly version: number;
  readonly stale: boolean;
  readonly basis: readonly SpecBasisStatus[];
}

export interface SpecScopeFilter {
  readonly deliveryId?: string | undefined;
  readonly projectId?: string | undefined;
  readonly kind?: string | undefined;
}

export interface SpecImpactEntry {
  readonly specId: string;
  readonly title: string;
  readonly kind: string;
  readonly scope: SpecScope;
  readonly version: number;
  readonly distance: number;
  readonly via: readonly string[];
  readonly stale: boolean;
}

export interface SpecImpactReport {
  readonly specId: string;
  readonly version: number;
  readonly entries: readonly SpecImpactEntry[];
}

export class SpecGraphService {
  constructor(private readonly options: SpecGraphServiceOptions) {}

  async resolveBasis(
    core: CoreHandle,
    inputs: readonly SpecBasisInput[],
    options: { specVersions?: ReadonlyMap<string, number> | undefined } = {},
  ): Promise<SpecBasisReference[]> {
    const references: SpecBasisReference[] = [];
    const seen = new Set<string>();

    for (const input of inputs) {
      const key = `${input.type}:${input.id}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      if (input.type === 'spec') {
        const projected = options.specVersions?.get(input.id);
        if (projected !== undefined) {
          references.push({ type: 'spec', id: input.id, version: projected });
          continue;
        }
        const meta = await this.options.specs.getMeta(core, input.id);
        if (!meta) {
          throw new EngineError(
            'SPEC_BASIS_INVALID',
            `Basis spec "${input.id}" was not found in Core "${core.manifest.id}".`,
          );
        }
        references.push({ type: 'spec', id: input.id, version: meta.currentVersion });
        continue;
      }

      if (input.type === 'source') {
        const source = await this.options.sources.get(core, input.id);
        if (source.currentVersion < 1) {
          throw new EngineError(
            'SPEC_BASIS_INVALID',
            `Basis source "${input.id}" has no captured snapshot.`,
            'Capture a snapshot before referencing the source as a specification basis.',
          );
        }
        references.push({ type: 'source', id: input.id, version: source.currentVersion });
        continue;
      }

      if (input.type === 'knowledge') {
        const entry = await this.options.knowledge.get(core, input.id);
        references.push({
          type: 'knowledge',
          id: input.id,
          revision: knowledgeRevision(entry),
        });
        continue;
      }

      const evidence = await this.readEvidence(core, input.id);
      if (!evidence) {
        throw new EngineError(
          'SPEC_BASIS_INVALID',
          `Basis evidence "${input.id}" was not found in Core "${core.manifest.id}".`,
        );
      }
      references.push({
        type: 'evidence',
        id: input.id,
        revision: evidenceRevision(evidence),
      });
    }

    return references;
  }

  async freshness(
    core: CoreHandle,
    specId: string,
    version?: number | undefined,
  ): Promise<SpecFreshness> {
    const document = await this.options.specs.get(core, specId, version);
    const basis: SpecBasisStatus[] = [];
    for (const reference of document.version.basis) {
      basis.push(await this.checkReference(core, reference));
    }
    return {
      specId: document.meta.id,
      title: document.meta.title,
      kind: document.meta.kind,
      scope: document.meta.scope,
      version: document.version.version,
      stale: basis.some((item) => item.stale),
      basis,
    };
  }

  async stale(core: CoreHandle, filter: SpecScopeFilter = {}): Promise<SpecFreshness[]> {
    let deliveryProjectIds: readonly string[] | null = null;
    if (filter.deliveryId !== undefined) {
      const delivery = await this.options.deliveries.get(core, filter.deliveryId);
      deliveryProjectIds = delivery.projectIds;
    }

    const specs = await this.options.specs.list(core, { kind: filter.kind });
    const result: SpecFreshness[] = [];
    for (const meta of specs) {
      if (
        filter.projectId !== undefined &&
        (meta.scope.type !== 'project' || meta.scope.projectId !== filter.projectId)
      ) {
        continue;
      }
      if (deliveryProjectIds !== null) {
        const belongs =
          meta.scope.type === 'delivery'
            ? meta.scope.deliveryId === filter.deliveryId
            : deliveryProjectIds.includes(meta.scope.projectId);
        if (!belongs) {
          continue;
        }
      }

      const current = await this.freshness(core, meta.id, meta.currentVersion);
      if (current.stale) {
        result.push(current);
      }
    }
    return result;
  }

  async impact(core: CoreHandle, specId: string): Promise<SpecImpactReport> {
    const target = await this.options.specs.get(core, specId);
    const specs = await this.options.specs.list(core);
    const current = new Map<string, number>();
    current.set(target.meta.id, target.meta.currentVersion);

    const dependents = new Map<string, Set<string>>();
    for (const meta of specs) {
      if (meta.id === target.meta.id) {
        continue;
      }
      const version = await this.options.specs.getVersion(core, meta.id, meta.currentVersion);
      if (!version) {
        continue;
      }
      current.set(meta.id, meta.currentVersion);
      for (const reference of version.basis) {
        if (reference.type !== 'spec') {
          continue;
        }
        const entries = dependents.get(reference.id) ?? new Set<string>();
        entries.add(meta.id);
        dependents.set(reference.id, entries);
      }
    }

    const entries: SpecImpactEntry[] = [];
    const visited = new Set<string>([target.meta.id]);
    const queue: Array<{ specId: string; distance: number; via: string[] }> = [];
    for (const dependentId of dependents.get(target.meta.id) ?? []) {
      queue.push({ specId: dependentId, distance: 1, via: [] });
    }

    while (queue.length > 0) {
      const item = queue.shift()!;
      if (visited.has(item.specId)) {
        continue;
      }
      visited.add(item.specId);
      const meta = specs.find((entry) => entry.id === item.specId);
      if (!meta) {
        continue;
      }
      const fresh = await this.freshness(core, meta.id, current.get(meta.id));
      entries.push({
        specId: meta.id,
        title: meta.title,
        kind: meta.kind,
        scope: meta.scope,
        version: current.get(meta.id) ?? meta.currentVersion,
        distance: item.distance,
        via: item.via,
        stale: fresh.stale,
      });
      for (const dependentId of dependents.get(meta.id) ?? []) {
        queue.push({
          specId: dependentId,
          distance: item.distance + 1,
          via: [...item.via, meta.id],
        });
      }
    }

    entries.sort(
      (left, right) => left.distance - right.distance || left.specId.localeCompare(right.specId),
    );
    return {
      specId: target.meta.id,
      version: target.meta.currentVersion,
      entries,
    };
  }

  private async checkReference(
    core: CoreHandle,
    reference: SpecBasisReference,
  ): Promise<SpecBasisStatus> {
    if (reference.type === 'spec') {
      const meta = await this.options.specs.getMeta(core, reference.id);
      if (!meta) {
        return basisMissing(reference, `Spec "${reference.id}" was not found.`);
      }
      return reference.version === meta.currentVersion
        ? basisCurrent(reference, meta.currentVersion)
        : basisDrift(
            reference,
            meta.currentVersion,
            `Spec "${reference.id}" moved from version ${reference.version} to ${meta.currentVersion}.`,
          );
    }

    if (reference.type === 'source') {
      try {
        const source = await this.options.sources.get(core, reference.id);
        return reference.version === source.currentVersion
          ? basisCurrent(reference, source.currentVersion)
          : basisDrift(
              reference,
              source.currentVersion,
              `Source "${reference.id}" moved from snapshot ${reference.version} to ${source.currentVersion}.`,
            );
      } catch (error) {
        if (error instanceof EngineError && error.code === 'SOURCE_NOT_FOUND') {
          return basisMissing(reference, `Source "${reference.id}" was not found.`);
        }
        throw error;
      }
    }

    if (reference.type === 'knowledge') {
      try {
        const entry = await this.options.knowledge.get(core, reference.id);
        const revision = knowledgeRevision(entry);
        return reference.revision === revision
          ? basisCurrent(reference, revision)
          : basisDrift(
              reference,
              revision,
              `Knowledge entry "${reference.id}" changed or its status changed.`,
            );
      } catch (error) {
        if (error instanceof EngineError && error.code === 'KNOWLEDGE_NOT_FOUND') {
          return basisMissing(reference, `Knowledge entry "${reference.id}" was not found.`);
        }
        throw error;
      }
    }

    try {
      const evidence = await this.readEvidence(core, reference.id);
      if (!evidence) {
        return basisMissing(reference, `Evidence "${reference.id}" was not found.`);
      }
      const revision = evidenceRevision(evidence);
      return reference.revision === revision
        ? basisCurrent(reference, revision)
        : basisDrift(reference, revision, `Evidence "${reference.id}" changed.`);
    } catch (error) {
      if (error instanceof EngineError && error.code === 'EVIDENCE_NOT_FOUND') {
        return basisMissing(reference, `Evidence "${reference.id}" was not found.`);
      }
      throw error;
    }
  }

  private async readEvidence(core: CoreHandle, id: string): Promise<Evidence | null> {
    const content = await core.storage.read(evidencePath(id));
    if (content === null) {
      return null;
    }
    return parseYamlWithSchema(content, evidenceSchema, `Evidence "${id}"`, 'EVIDENCE_INVALID');
  }
}

function knowledgeRevision(entry: KnowledgeEntry): string {
  return hashValue({
    id: entry.id,
    kind: entry.kind,
    title: entry.title,
    content: entry.content,
    status: entry.status,
    deliveryId: entry.deliveryId,
    sourceEventIds: entry.sourceEventIds,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  });
}

function evidenceRevision(evidence: Evidence): string {
  return hashValue({
    id: evidence.id,
    deliveryId: evidence.deliveryId,
    changeId: evidence.changeId,
    kind: evidence.kind,
    summary: evidence.summary,
    command: evidence.command,
    url: evidence.url,
    metadata: evidence.metadata,
    createdAt: evidence.createdAt,
  });
}

function hashValue(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function basisMissing(reference: SpecBasisReference, reason: string): SpecBasisStatus {
  return {
    reference,
    stale: true,
    reason,
    currentVersion: null,
    currentRevision: null,
  };
}

function basisCurrent(reference: SpecBasisReference, current: number | string): SpecBasisStatus {
  return {
    reference,
    stale: false,
    reason: null,
    currentVersion: typeof current === 'number' ? current : null,
    currentRevision: typeof current === 'string' ? current : null,
  };
}

function basisDrift(
  reference: SpecBasisReference,
  current: number | string,
  reason: string,
): SpecBasisStatus {
  return {
    reference,
    stale: true,
    reason,
    currentVersion: typeof current === 'number' ? current : null,
    currentRevision: typeof current === 'string' ? current : null,
  };
}
