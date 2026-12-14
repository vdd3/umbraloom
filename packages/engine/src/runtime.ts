/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolve } from 'node:path';
import type { Clock } from './clock';
import { CoreRegistry } from './core/core-registry';
import { FileIndexStore } from './index/index-store';
import { FolderLockManager, type FolderLockManagerOptions } from './locking/folder-lock-manager';
import type { LockManager } from './locking/lock-manager';
import { FileProjectPointerStore } from './project/project-pointer-store';
import { ProjectRegistry } from './project/project-registry';
import { FolderStorageProvider } from './storage/folder-storage-provider';

export interface UmbraloomRuntimeOptions {
  home: string;
  clock: Clock;
  lockOptions?: FolderLockManagerOptions | undefined;
}

export interface UmbraloomRuntime {
  readonly home: string;
  readonly coreRegistry: CoreRegistry;
  readonly projectRegistry: ProjectRegistry;
}

export function createUmbraloomRuntime(options: UmbraloomRuntimeOptions): UmbraloomRuntime {
  const home = resolve(options.home);
  const homeStorage = new FolderStorageProvider(home);
  const indexStore = new FileIndexStore(homeStorage);
  const lockOptions = options.lockOptions ?? {};
  const createLockManager = (root: string): LockManager => new FolderLockManager(root, lockOptions);

  const coreRegistry = new CoreRegistry({
    indexStore,
    indexLock: createLockManager(home),
    clock: options.clock,
    createStorage: (location) => new FolderStorageProvider(location),
    createLockManager,
  });

  const projectRegistry = new ProjectRegistry({
    cores: coreRegistry,
    pointers: new FileProjectPointerStore(),
    clock: options.clock,
  });

  return { home, coreRegistry, projectRegistry };
}
