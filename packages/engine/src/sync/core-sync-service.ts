/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { Clock } from '../clock';
import type { CoreHandle, CoreRegistry } from '../core/core-registry';
import { coreManifestSchema } from '../core/core-schema';
import { EngineError } from '../errors';
import type { IdGenerator } from '../id-generator';
import { ensureValidId } from '../ids';
import type { LockManager } from '../locking/lock-manager';
import { parseYamlWithSchema } from '../yaml';
import {
  applyCoreChanges,
  hashCoreSnapshot,
  readCoreSnapshot,
  resolveCorePath,
  snapshotChanges,
  type CoreFileSnapshot,
} from './core-file-snapshot';
import {
  conflictFileContent,
  hasConflictMarkers,
  mergeCoreSnapshots,
  type CoreSyncConflict,
} from './core-sync-merge';
import {
  detectCoreSyncTransportKind,
  type CoreSyncConflictWorkspace,
  type CoreSyncMode,
  type CoreSyncOrigin,
  type CoreSyncState,
  type CoreSyncTransportKind,
} from './core-sync-schema';
import { CoreSyncStateStore } from './core-sync-state-store';
import { createCoreSyncTransport, type CoreSyncTransport } from './core-sync-transport';

export interface CoreSyncServiceOptions {
  readonly coreRegistry: CoreRegistry;
  readonly home: string;
  readonly locks: LockManager;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface CloneCoreInput {
  readonly remote: string;
  readonly transport?: CoreSyncTransportKind;
  readonly localPath?: string;
}

export interface CloneCoreResult {
  readonly core: CoreHandle;
  readonly state: CoreSyncState;
}

export type CoreSyncResult = CoreSyncSyncedResult | CoreSyncConflictsResult;

export interface CoreSyncSyncedResult {
  readonly status: 'synced';
  readonly coreId: string;
  readonly origin: CoreSyncOrigin;
  readonly mode: CoreSyncMode;
  readonly pushed: number;
  readonly pulled: number;
}

export interface CoreSyncConflictsResult {
  readonly status: 'conflicts';
  readonly coreId: string;
  readonly origin: CoreSyncOrigin;
  readonly mode: CoreSyncMode;
  readonly conflictPaths: string[];
  readonly workspace: string;
}

export interface CoreSyncStatus {
  readonly coreId: string;
  readonly origin: CoreSyncOrigin;
  readonly lastSyncedAt: string;
  readonly pendingConflict: {
    readonly syncId: string;
    readonly createdAt: string;
    readonly mode: CoreSyncMode;
    readonly workspace: string;
    readonly conflictPaths: string[];
  } | null;
}

export class CoreSyncService {
  private readonly stateStore: CoreSyncStateStore;

  constructor(private readonly options: CoreSyncServiceOptions) {
    this.stateStore = new CoreSyncStateStore(options.home);
  }

  async clone(input: CloneCoreInput): Promise<CloneCoreResult> {
    const transportKind = input.transport ?? detectCoreSyncTransportKind(input.remote);
    const origin: CoreSyncOrigin = {
      transport: transportKind,
      location: transportKind === 'folder' ? resolve(input.remote) : input.remote,
    };
    const transport = this.createTransport(origin);
    const remote = await transport.read();
    const manifestContent = remote.get('core.yaml');
    if (manifestContent === undefined) {
      throw new EngineError(
        'CORE_SYNC_INVALID',
        `Remote does not contain a Core manifest at "${origin.location}".`,
      );
    }
    const manifest = parseYamlWithSchema(
      manifestContent,
      coreManifestSchema,
      `Remote Core at "${origin.location}"`,
      'CORE_SYNC_INVALID',
    );
    const localPath = resolve(input.localPath ?? join(this.options.home, 'cores', manifest.id));
    const cores = await this.options.coreRegistry.listCores();
    const existing = cores.find((entry) => entry.registration.id === manifest.id);
    if (existing) {
      throw new EngineError(
        'CORE_ID_CONFLICT',
        `Core ID "${manifest.id}" is already registered from ${existing.registration.location}.`,
        'A local replica uses the same logical Core ID. Use a fresh local index or remove the existing registration first.',
      );
    }
    if (cores.some((entry) => resolve(entry.registration.location) === localPath)) {
      throw new EngineError(
        'CORE_LOCATION_CONFLICT',
        `A Core is already registered at ${localPath}.`,
      );
    }
    if (await pathExists(localPath)) {
      throw new EngineError(
        'CORE_LOCATION_CONFLICT',
        `The local replica path ${localPath} already exists.`,
        'Choose an empty path with `--path` or remove the existing directory.',
      );
    }

    await applyCoreChanges(localPath, { put: remote, delete: [] });
    let core: CoreHandle;
    try {
      core = await this.options.coreRegistry.joinCore(localPath);
    } catch (error) {
      await rm(localPath, { recursive: true, force: true });
      throw error;
    }

    const state: CoreSyncState = {
      schemaVersion: 1,
      coreId: manifest.id,
      origin,
      lastSyncedAt: this.options.clock.now().toISOString(),
      base: hashCoreSnapshot(remote),
      pendingConflict: null,
    };
    await this.stateStore.write(manifest.id, state);
    return { core, state };
  }

  async sync(coreId: string, mode: CoreSyncMode = 'both'): Promise<CoreSyncResult> {
    ensureValidId(coreId, 'Core ID');
    return this.withSyncLock(coreId, async () => {
      const state = await this.requireState(coreId);
      if (state.pendingConflict) {
        throw this.pendingConflictError(coreId, state.pendingConflict.syncId);
      }

      const [handle, local, remote] = await this.readBoth(coreId, state);
      const merge = mergeCoreSnapshots(state.base, local, remote);
      if (merge.conflicts.length > 0) {
        return this.openConflictWorkspace(coreId, state, local, remote, merge.conflicts, mode);
      }

      const counts = await this.applyMerged(
        handle,
        this.createTransport(state.origin),
        local,
        remote,
        merge.merged,
        mode,
      );
      await this.stateStore.write(coreId, {
        ...state,
        base: hashCoreSnapshot(baseForMode(mode, local, remote, merge.merged)),
        lastSyncedAt: this.options.clock.now().toISOString(),
        pendingConflict: null,
      });
      return {
        status: 'synced',
        coreId,
        origin: state.origin,
        mode,
        pushed: counts.pushed,
        pulled: counts.pulled,
      };
    });
  }

  async continueSync(coreId: string): Promise<CoreSyncSyncedResult> {
    ensureValidId(coreId, 'Core ID');
    return this.withSyncLock(coreId, async () => {
      const state = await this.requireState(coreId);
      const pending = state.pendingConflict;
      if (!pending) {
        throw new EngineError(
          'CORE_SYNC_INVALID',
          `No sync conflict is pending for Core "${coreId}".`,
        );
      }

      const [handle, local, remote] = await this.readBoth(coreId, state);
      if (
        !hashMapsEqual(hashCoreSnapshot(local), pending.localHashes) ||
        !hashMapsEqual(hashCoreSnapshot(remote), pending.remoteHashes)
      ) {
        throw new EngineError(
          'CORE_SYNC_CONFLICT',
          'The local or remote Core changed while sync conflicts were pending.',
          'Run `umbraloom core sync --abort`, then `umbraloom core sync` to start a fresh sync.',
        );
      }

      const merge = mergeCoreSnapshots(state.base, local, remote);
      const workspace = this.stateStore.workspacePath(coreId, pending.syncId);
      const resolved = await this.readResolvedConflicts(workspace, pending.conflictPaths);
      for (const path of pending.conflictPaths) {
        const content = resolved.get(path);
        if (content === undefined) {
          merge.merged.delete(path);
        } else {
          merge.merged.set(path, content);
        }
      }

      const counts = await this.applyMerged(
        handle,
        this.createTransport(state.origin),
        local,
        remote,
        merge.merged,
        pending.mode,
      );
      await this.stateStore.write(coreId, {
        ...state,
        base: hashCoreSnapshot(baseForMode(pending.mode, local, remote, merge.merged)),
        lastSyncedAt: this.options.clock.now().toISOString(),
        pendingConflict: null,
      });
      await this.stateStore.removeWorkspace(coreId, pending.syncId);
      return {
        status: 'synced',
        coreId,
        origin: state.origin,
        mode: pending.mode,
        pushed: counts.pushed,
        pulled: counts.pulled,
      };
    });
  }

  async abortSync(coreId: string): Promise<boolean> {
    ensureValidId(coreId, 'Core ID');
    return this.withSyncLock(coreId, async () => {
      const state = await this.requireState(coreId);
      if (!state.pendingConflict) {
        return false;
      }
      await this.stateStore.removeWorkspace(coreId, state.pendingConflict.syncId);
      await this.stateStore.write(coreId, { ...state, pendingConflict: null });
      return true;
    });
  }

  async status(coreId: string): Promise<CoreSyncStatus | null> {
    ensureValidId(coreId, 'Core ID');
    const state = await this.stateStore.read(coreId);
    if (!state) {
      return null;
    }
    return {
      coreId: state.coreId,
      origin: state.origin,
      lastSyncedAt: state.lastSyncedAt,
      pendingConflict: state.pendingConflict
        ? {
            syncId: state.pendingConflict.syncId,
            createdAt: state.pendingConflict.createdAt,
            mode: state.pendingConflict.mode,
            workspace: this.stateStore.workspacePath(coreId, state.pendingConflict.syncId),
            conflictPaths: state.pendingConflict.conflictPaths,
          }
        : null,
    };
  }

  private async readBoth(
    coreId: string,
    state: CoreSyncState,
  ): Promise<[CoreHandle, CoreFileSnapshot, CoreFileSnapshot]> {
    const handle = await this.options.coreRegistry.resolveCoreById(coreId);
    const local = await readCoreSnapshot(handle.registration.location);
    const remote = await this.createTransport(state.origin).read();
    return [handle, local, remote];
  }

  private async openConflictWorkspace(
    coreId: string,
    state: CoreSyncState,
    local: CoreFileSnapshot,
    remote: CoreFileSnapshot,
    conflicts: readonly CoreSyncConflict[],
    mode: CoreSyncMode,
  ): Promise<CoreSyncConflictsResult> {
    const syncId = `sync-${this.options.ids.next()}`;
    ensureValidId(syncId, 'Sync ID');
    const createdAt = this.options.clock.now().toISOString();
    const conflictPaths = conflicts.map((conflict) => conflict.path);
    const manifest: CoreSyncConflictWorkspace = {
      schemaVersion: 1,
      coreId,
      syncId,
      createdAt,
      origin: state.origin,
      conflicts: conflicts.map((conflict) => ({
        path: conflict.path,
        baseExists: state.base[conflict.path] !== undefined,
        localExists: conflict.local !== null,
        remoteExists: conflict.remote !== null,
      })),
    };
    await this.stateStore.writeWorkspaceManifest(coreId, manifest);
    const workspace = this.stateStore.workspacePath(coreId, syncId);
    for (const conflict of conflicts) {
      const target = resolveCorePath(workspace, conflict.path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, conflictFileContent(conflict.local, conflict.remote), 'utf8');
    }
    await this.stateStore.write(coreId, {
      ...state,
      pendingConflict: {
        syncId,
        createdAt,
        mode,
        conflictPaths,
        localHashes: hashCoreSnapshot(local),
        remoteHashes: hashCoreSnapshot(remote),
      },
    });
    return {
      status: 'conflicts',
      coreId,
      origin: state.origin,
      mode,
      conflictPaths,
      workspace,
    };
  }

  private async readResolvedConflicts(
    workspace: string,
    conflictPaths: readonly string[],
  ): Promise<Map<string, string>> {
    const resolved = new Map<string, string>();
    for (const path of conflictPaths) {
      const target = resolveCorePath(workspace, path);
      let content: string;
      try {
        content = await readFile(target, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          continue;
        }
        throw error;
      }
      if (hasConflictMarkers(content)) {
        throw new EngineError(
          'CORE_SYNC_CONFLICT',
          `The conflict for "${path}" still contains conflict markers.`,
          'Resolve the file in the conflict workspace, then run `umbraloom core sync --continue`.',
        );
      }
      resolved.set(path, content);
    }
    return resolved;
  }

  private async applyMerged(
    handle: CoreHandle,
    transport: CoreSyncTransport,
    local: CoreFileSnapshot,
    remote: CoreFileSnapshot,
    merged: CoreFileSnapshot,
    mode: CoreSyncMode,
  ): Promise<{ pushed: number; pulled: number }> {
    const remoteChanges = snapshotChanges(remote, merged);
    const localChanges = snapshotChanges(local, merged);
    if (mode !== 'pull') {
      await transport.apply(remoteChanges, `umbraloom: sync Core ${handle.manifest.id}`);
    }
    if (mode !== 'push') {
      await applyCoreChanges(handle.registration.location, localChanges);
    }
    return {
      pushed: mode === 'pull' ? 0 : remoteChanges.put.size + remoteChanges.delete.length,
      pulled: mode === 'push' ? 0 : localChanges.put.size + localChanges.delete.length,
    };
  }

  private createTransport(origin: CoreSyncOrigin): CoreSyncTransport {
    return createCoreSyncTransport(origin, {
      gitCacheDirectory: this.stateStore.gitCachePath(origin.location),
    });
  }

  private async requireState(coreId: string): Promise<CoreSyncState> {
    const state = await this.stateStore.read(coreId);
    if (!state) {
      throw new EngineError(
        'CORE_SYNC_NOT_LINKED',
        `Core "${coreId}" is not linked to a remote Core.`,
        'Create a local replica with `umbraloom core clone <remote>`.',
      );
    }
    return state;
  }

  private async withSyncLock<T>(coreId: string, callback: () => Promise<T>): Promise<T> {
    return this.options.locks.withLock(`core-sync-${coreId}`, callback);
  }

  private pendingConflictError(coreId: string, syncId: string): EngineError {
    const workspace = this.stateStore.workspacePath(coreId, syncId);
    return new EngineError(
      'CORE_SYNC_PENDING',
      `Core "${coreId}" has pending sync conflicts in ${workspace}.`,
      'Resolve the conflict files, then run `umbraloom core sync --continue`, or discard them with `umbraloom core sync --abort`.',
    );
  }
}

function baseForMode(
  mode: CoreSyncMode,
  local: CoreFileSnapshot,
  remote: CoreFileSnapshot,
  merged: CoreFileSnapshot,
): CoreFileSnapshot {
  if (mode === 'pull') {
    return remote;
  }
  if (mode === 'push') {
    return local;
  }
  return merged;
}

function hashMapsEqual(
  left: Readonly<Record<string, string>>,
  right: Readonly<Record<string, string>>,
): boolean {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  return leftKeys.every((key, index) => rightKeys[index] === key && left[key] === right[key]);
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}
