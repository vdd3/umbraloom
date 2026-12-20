/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeClock,
  SequentialIdGenerator,
  createTempDirectory,
  type TempDirectory,
} from '@umbraloom/test-kit';
import { createCli } from '../src/cli';
import { readGitBranch } from '../src/branch';

const directories: TempDirectory[] = [];
let output: string[] = [];

beforeEach(() => {
  output = [];
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    output.push(args.map((value) => String(value)).join(' '));
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

async function createTemp(): Promise<TempDirectory> {
  const directory = await createTempDirectory();
  directories.push(directory);
  return directory;
}

describe('CLI branch context', () => {
  it('reads the current Git branch and falls back to no branch outside Git', async () => {
    const temp = await createTemp();
    const repository = join(temp.path, 'repository');
    const outside = join(temp.path, 'outside');
    await mkdir(repository);
    await mkdir(outside);
    await promisify(execFile)('git', ['init', '-q'], { cwd: repository });
    await promisify(execFile)('git', ['symbolic-ref', 'HEAD', 'refs/heads/feat/refunds'], {
      cwd: repository,
    });

    expect(await readGitBranch(repository)).toBe('feat/refunds');
    expect(await readGitBranch(outside)).toBeNull();
  });

  it('binds deliveries per branch and requires explicit selection', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const project = join(temp.path, 'project');
    await mkdir(project);
    let branch: string | null = 'feat/alpha';
    const ids = new SequentialIdGenerator();
    const clock = new FakeClock(new Date('2026-03-01T10:00:00.000Z'));

    const run = async (args: string[]): Promise<string[]> => {
      const start = output.length;
      const program = createCli({
        version: '0.0.0-test',
        clock,
        ids,
        home,
        cwd: project,
        resolveBranch: async () => branch,
      });
      await program.parseAsync(['node', 'umbraloom', ...args]);
      return output.slice(start);
    };

    await run(['init', '-p']);
    await run(['project', 'add']);
    await run(['delivery', 'create', 'Alpha', '--id', 'alpha']);
    await run(['delivery', 'create', 'Beta', '--id', 'beta']);

    let status = (await run(['status'])).join('\n');
    expect(status).toContain('Branch: feat/alpha');
    expect(status).toContain('Selected delivery: none');

    await run(['delivery', 'use', 'alpha']);
    status = (await run(['status'])).join('\n');
    expect(status).toContain('Selected delivery: alpha');

    branch = 'feat/beta';
    status = (await run(['status'])).join('\n');
    expect(status).toContain('Branch: feat/beta');
    expect(status).toContain('Selected delivery: none');

    await run(['delivery', 'use', 'beta']);
    status = (await run(['status'])).join('\n');
    expect(status).toContain('Selected delivery: beta');

    branch = 'feat/alpha-two';
    await run(['delivery', 'use', 'alpha']);
    status = (await run(['status'])).join('\n');
    expect(status).toContain('Selected delivery: alpha');

    branch = 'feat/alpha';
    status = (await run(['status'])).join('\n');
    expect(status).toContain('Selected delivery: alpha');

    branch = 'feat/beta';
    status = (await run(['status'])).join('\n');
    expect(status).toContain('Selected delivery: beta');

    branch = 'feat/unbound';
    status = (await run(['status'])).join('\n');
    expect(status).toContain('Branch: feat/unbound');
    expect(status).toContain('Selected delivery: none');
    const list = (await run(['delivery', 'list'])).join('\n');
    expect(list).not.toContain('* alpha');
    expect(list).not.toContain('* beta');
  });
});
