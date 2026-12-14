/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, describe, expect, it } from 'vitest';
import { createTempDirectory, type TempDirectory } from '@umbraloom/test-kit';
import { FolderLockManager } from '../src';

const directories: TempDirectory[] = [];

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

async function createTemp(): Promise<TempDirectory> {
  const directory = await createTempDirectory();
  directories.push(directory);
  return directory;
}

describe('FolderLockManager', () => {
  it('times out when the lock is already held', async () => {
    const directory = await createTemp();
    const locks = new FolderLockManager(directory.path, {
      timeoutMs: 100,
      retryDelayMs: 10,
    });

    let timedOut = false;
    await locks.withLock('projects', async () => {
      try {
        await locks.withLock('projects', async () => undefined);
      } catch (error) {
        timedOut = (error as { code?: string }).code === 'LOCK_TIMEOUT';
      }
    });

    expect(timedOut).toBe(true);
  });

  it('waits for the current holder before entering', async () => {
    const directory = await createTemp();
    const locks = new FolderLockManager(directory.path, {
      timeoutMs: 1000,
      retryDelayMs: 10,
    });
    const order: string[] = [];

    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let entered: () => void = () => undefined;
    const enteredPromise = new Promise<void>((resolve) => {
      entered = resolve;
    });

    const first = locks.withLock('projects', async () => {
      order.push('first-start');
      entered();
      await gate;
      order.push('first-end');
    });
    await enteredPromise;

    const second = locks.withLock('projects', async () => {
      order.push('second');
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(order).toEqual(['first-start']);

    release();
    await Promise.all([first, second]);
    expect(order).toEqual(['first-start', 'first-end', 'second']);
  });
});
