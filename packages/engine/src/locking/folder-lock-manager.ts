/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createHash } from 'node:crypto';
import { mkdir, open, rm, type FileHandle } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { EngineError } from '../errors';
import type { LockManager } from './lock-manager';

export interface FolderLockManagerOptions {
  timeoutMs?: number;
  retryDelayMs?: number;
}

export class FolderLockManager implements LockManager {
  private readonly root: string;
  private readonly lockDirectory: string;
  private readonly timeoutMs: number;
  private readonly retryDelayMs: number;

  constructor(root: string, options: FolderLockManagerOptions = {}) {
    this.root = resolve(root);
    this.lockDirectory = join(this.root, '.locks');
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.retryDelayMs = options.retryDelayMs ?? 50;
  }

  private lockPath(key: string): string {
    const digest = createHash('sha256').update(key).digest('hex').slice(0, 32);
    return join(this.lockDirectory, `${digest}.lock`);
  }

  async withLock<T>(key: string, callback: () => Promise<T>): Promise<T> {
    const lockPath = this.lockPath(key);
    await mkdir(this.lockDirectory, { recursive: true });
    const deadline = Date.now() + this.timeoutMs;
    let handle: FileHandle | null = null;

    while (handle === null) {
      try {
        handle = await open(lockPath, 'wx');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
          throw error;
        }
        if (Date.now() >= deadline) {
          throw new EngineError(
            'LOCK_TIMEOUT',
            `Timed out waiting for lock "${key}".`,
            `Another process may still be using ${this.root}.`,
          );
        }
        await delay(this.retryDelayMs);
      }
    }

    try {
      return await callback();
    } finally {
      await handle.close();
      await rm(lockPath, { force: true });
    }
  }
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}
