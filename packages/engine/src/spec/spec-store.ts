/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import { EngineError } from '../errors';
import { ensureValidId } from '../ids';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  specMetaPath,
  specMetaSchema,
  specVersionPath,
  specVersionSchema,
  type CreateSpecVersionInput,
  type SpecDocument,
  type SpecMeta,
  type SpecScope,
  type SpecVersion,
  type UpdateSpecVersionInput,
} from './spec-schema';

export interface ListSpecsFilter {
  kind?: string | undefined;
  scopeType?: SpecScope['type'] | undefined;
  deliveryId?: string | undefined;
  projectId?: string | undefined;
}

export class SpecStore {
  constructor(private readonly clock: Clock) {}

  async list(core: CoreHandle, filter: ListSpecsFilter = {}): Promise<SpecMeta[]> {
    const entries = await core.storage.list('specs');
    const specs: SpecMeta[] = [];

    for (const entry of entries) {
      if (entry.type !== 'directory') {
        continue;
      }
      const meta = await this.getMeta(core, entry.name);
      if (!meta) {
        continue;
      }
      if (
        (filter.kind === undefined || meta.kind === filter.kind) &&
        (filter.scopeType === undefined || meta.scope.type === filter.scopeType) &&
        (filter.deliveryId === undefined ||
          (meta.scope.type === 'delivery' && meta.scope.deliveryId === filter.deliveryId)) &&
        (filter.projectId === undefined ||
          (meta.scope.type === 'project' && meta.scope.projectId === filter.projectId))
      ) {
        specs.push(meta);
      }
    }

    return specs.sort((left, right) => left.id.localeCompare(right.id));
  }

  async getMeta(core: CoreHandle, specId: string): Promise<SpecMeta | null> {
    ensureValidId(specId, 'Spec ID');
    const content = await core.storage.read(specMetaPath(specId));
    if (content === null) {
      return null;
    }

    const meta = parseYamlWithSchema(
      content,
      specMetaSchema,
      `Spec manifest "${specId}"`,
      'SPEC_INVALID',
    );
    if (meta.id !== specId) {
      throw new EngineError(
        'SPEC_INVALID',
        `Spec manifest "${specId}" declares a different ID "${meta.id}".`,
      );
    }

    return meta;
  }

  async getVersion(core: CoreHandle, specId: string, version: number): Promise<SpecVersion | null> {
    ensureValidId(specId, 'Spec ID');
    if (!Number.isInteger(version) || version < 1) {
      throw new EngineError('INVALID_INPUT', `Spec version "${version}" is invalid.`);
    }
    const content = await core.storage.read(specVersionPath(specId, version));
    if (content === null) {
      return null;
    }

    const specVersion = parseYamlWithSchema(
      content,
      specVersionSchema,
      `Spec "${specId}" version ${version}`,
      'SPEC_INVALID',
    );
    if (specVersion.id !== specId || specVersion.version !== version) {
      throw new EngineError(
        'SPEC_INVALID',
        `Spec version file for "${specId}" version ${version} does not match its path.`,
      );
    }

    return specVersion;
  }

  async get(core: CoreHandle, specId: string, version?: number | undefined): Promise<SpecDocument> {
    const meta = await this.getMeta(core, specId);
    if (!meta) {
      throw new EngineError(
        'SPEC_NOT_FOUND',
        `Spec "${specId}" was not found in Core "${core.manifest.id}".`,
        'Run `umbraloom spec list` to see current specs.',
      );
    }

    const targetVersion = version ?? meta.currentVersion;
    const specVersion = await this.getVersion(core, specId, targetVersion);
    if (!specVersion) {
      throw new EngineError(
        'SPEC_NOT_FOUND',
        `Spec "${specId}" has no version ${targetVersion}.`,
        `Its current version is ${meta.currentVersion}.`,
      );
    }

    return { meta, version: specVersion };
  }

  async add(core: CoreHandle, input: CreateSpecVersionInput): Promise<SpecDocument> {
    ensureValidId(input.id, 'Spec ID');
    if (await this.getMeta(core, input.id)) {
      throw new EngineError(
        'SPEC_ALREADY_EXISTS',
        `Spec "${input.id}" already exists in Core "${core.manifest.id}".`,
      );
    }

    const now = this.clock.now().toISOString();
    const meta: SpecMeta = {
      schemaVersion: 1,
      id: input.id,
      title: input.title,
      kind: input.kind,
      scope: input.scope,
      currentVersion: 1,
      createdAt: now,
      updatedAt: now,
    };
    const version: SpecVersion = {
      schemaVersion: 1,
      id: input.id,
      title: input.title,
      kind: input.kind,
      scope: input.scope,
      version: 1,
      content: input.content,
      changeId: input.changeId,
      createdAt: now,
      basis: [...(input.basis ?? [])],
    };

    await core.storage.write(specVersionPath(input.id, 1), stringifyYaml(version));
    await core.storage.write(specMetaPath(input.id), stringifyYaml(meta));
    return { meta, version };
  }

  async update(core: CoreHandle, input: UpdateSpecVersionInput): Promise<SpecDocument> {
    const meta = await this.getMeta(core, input.id);
    if (!meta) {
      throw new EngineError('SPEC_NOT_FOUND', `Spec "${input.id}" was not found.`);
    }

    const now = this.clock.now().toISOString();
    const nextVersion = meta.currentVersion + 1;
    const previous = await this.getVersion(core, meta.id, meta.currentVersion);
    const basis = input.basis === undefined ? (previous?.basis ?? []) : [...input.basis];
    const version: SpecVersion = {
      schemaVersion: 1,
      id: meta.id,
      title: meta.title,
      kind: meta.kind,
      scope: meta.scope,
      version: nextVersion,
      content: input.content,
      changeId: input.changeId,
      createdAt: now,
      basis,
    };
    const updatedMeta: SpecMeta = {
      ...meta,
      currentVersion: nextVersion,
      updatedAt: now,
    };

    await core.storage.write(specVersionPath(input.id, nextVersion), stringifyYaml(version));
    await core.storage.write(specMetaPath(input.id), stringifyYaml(updatedMeta));
    return { meta: updatedMeta, version };
  }
}
