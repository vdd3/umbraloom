/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { EngineError } from '../errors';
import { isValidId } from '../ids';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  coreSyncConflictWorkspaceSchema,
  coreSyncStateSchema,
  type CoreSyncConflictWorkspace,
  type CoreSyncState,
} from './core-sync-schema';

export class CoreSyncStateStore {
  constructor(private readonly home: string) {}

  statePath(coreId: string): string {
    this.assertId(coreId, 'Core ID');
    return join(this.home, 'sync', coreId, 'state.yaml');
  }

  workspacePath(coreId: string, syncId: string): string {
    this.assertId(coreId, 'Core ID');
    this.assertId(syncId, 'Sync ID');
    return join(this.home, 'sync', coreId, 'conflicts', syncId);
  }

  gitCachePath(remote: string): string {
    const digest = createHash('sha256').update(remote).digest('hex').slice(0, 16);
    return join(this.home, 'sync', 'git', digest);
  }

  async read(coreId: string): Promise<CoreSyncState | null> {
    let content: string;
    try {
      content = await readFile(this.statePath(coreId), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }

    const state = parseYamlWithSchema(
      content,
      coreSyncStateSchema,
      `Core sync state for "${coreId}"`,
      'CORE_SYNC_INVALID',
    );
    if (state.coreId !== coreId) {
      throw new EngineError(
        'CORE_SYNC_INVALID',
        `Core sync state for "${coreId}" belongs to Core "${state.coreId}".`,
      );
    }
    return state;
  }

  async write(coreId: string, state: CoreSyncState): Promise<void> {
    const path = this.statePath(coreId);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, stringifyYaml(state), 'utf8');
  }

  async writeWorkspaceManifest(coreId: string, manifest: CoreSyncConflictWorkspace): Promise<void> {
    const directory = this.workspacePath(coreId, manifest.syncId);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'manifest.yaml'), stringifyYaml(manifest), 'utf8');
  }

  async readWorkspaceManifest(coreId: string, syncId: string): Promise<CoreSyncConflictWorkspace> {
    const path = join(this.workspacePath(coreId, syncId), 'manifest.yaml');
    const content = await readFile(path, 'utf8');
    return parseYamlWithSchema(
      content,
      coreSyncConflictWorkspaceSchema,
      `Sync conflict workspace for "${coreId}"`,
      'CORE_SYNC_INVALID',
    );
  }

  async removeWorkspace(coreId: string, syncId: string): Promise<void> {
    await rm(this.workspacePath(coreId, syncId), { recursive: true, force: true });
  }

  private assertId(value: string, label: string): void {
    if (!isValidId(value)) {
      throw new EngineError('CORE_SYNC_INVALID', `${label} "${value}" is invalid.`);
    }
  }
}
