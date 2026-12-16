/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { execFile } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { EngineError } from '../errors';
import {
  applyCoreChanges,
  readCoreSnapshot,
  type CoreFileChanges,
  type CoreFileSnapshot,
} from './core-file-snapshot';
import type { CoreSyncOrigin } from './core-sync-schema';

export interface CoreSyncTransport {
  readonly origin: CoreSyncOrigin;
  read(): Promise<CoreFileSnapshot>;
  apply(changes: CoreFileChanges, message: string): Promise<void>;
}

export interface CoreSyncTransportOptions {
  readonly gitCacheDirectory: string;
}

export function createCoreSyncTransport(
  origin: CoreSyncOrigin,
  options: CoreSyncTransportOptions,
): CoreSyncTransport {
  return origin.transport === 'git'
    ? new GitCoreSyncTransport(origin, options.gitCacheDirectory)
    : new FolderCoreSyncTransport(origin);
}

class FolderCoreSyncTransport implements CoreSyncTransport {
  constructor(readonly origin: CoreSyncOrigin) {}

  async read(): Promise<CoreFileSnapshot> {
    try {
      return await readCoreSnapshot(this.origin.location);
    } catch (error) {
      throw syncUnavailable(this.origin, error);
    }
  }

  async apply(changes: CoreFileChanges): Promise<void> {
    try {
      await applyCoreChanges(this.origin.location, changes);
    } catch (error) {
      throw syncUnavailable(this.origin, error);
    }
  }
}

class GitCoreSyncTransport implements CoreSyncTransport {
  constructor(
    readonly origin: CoreSyncOrigin,
    private readonly cacheDirectory: string,
  ) {}

  async read(): Promise<CoreFileSnapshot> {
    await this.ensureCache();
    await this.fetchAndReset();
    return readCoreSnapshot(this.cacheDirectory);
  }

  async apply(changes: CoreFileChanges, message: string): Promise<void> {
    if (changes.put.size === 0 && changes.delete.length === 0) {
      return;
    }

    await this.ensureCache();
    await applyCoreChanges(this.cacheDirectory, changes);
    await runGit(['add', '-A'], this.cacheDirectory);
    const status = await runGit(['status', '--porcelain'], this.cacheDirectory);
    if (status.stdout.trim().length === 0) {
      return;
    }

    await runGit(
      [
        '-c',
        'user.name=Umbraloom',
        '-c',
        'user.email=umbraloom@localhost',
        'commit',
        '--quiet',
        '-m',
        message,
      ],
      this.cacheDirectory,
    );
    await runGit(['push', '--quiet'], this.cacheDirectory);
  }

  private async ensureCache(): Promise<void> {
    const hasCache = await pathExists(this.cacheDirectory);
    if (hasCache) {
      const hasGit = await pathExists(join(this.cacheDirectory, '.git'));
      if (!hasGit) {
        throw new EngineError(
          'CORE_SYNC_UNAVAILABLE',
          `Git cache "${this.cacheDirectory}" exists but is not a Git repository.`,
          'Remove the cache directory and run the sync again.',
        );
      }
      return;
    }

    await mkdir(dirname(this.cacheDirectory), { recursive: true });
    await runGit(['clone', '--quiet', '--', this.origin.location, this.cacheDirectory], undefined);
  }

  private async fetchAndReset(): Promise<void> {
    await runGit(['fetch', '--quiet'], this.cacheDirectory);
    const upstream = await runGit(
      ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'],
      this.cacheDirectory,
    );
    await runGit(['reset', '--hard', '--quiet', upstream.stdout.trim()], this.cacheDirectory);
    await runGit(['clean', '-fd', '--quiet'], this.cacheDirectory);
  }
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

async function runGit(
  args: readonly string[],
  cwd: string | undefined,
): Promise<{ stdout: string; stderr: string }> {
  try {
    const result = await promisify(execFile)('git', [...args], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return { stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    const failure = error as {
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    const detail = (failure.stderr || failure.stdout || failure.message || '').trim();
    throw new EngineError(
      'CORE_SYNC_UNAVAILABLE',
      `Git transport failed${detail ? `: ${detail}` : '.'}`,
      'Check the Git remote, credentials, and local Git configuration, then retry.',
    );
  }
}

function syncUnavailable(origin: CoreSyncOrigin, error: unknown): EngineError {
  if (error instanceof EngineError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  return new EngineError(
    'CORE_SYNC_UNAVAILABLE',
    `Cannot access ${origin.transport} Core at "${origin.location}": ${message}`,
  );
}
