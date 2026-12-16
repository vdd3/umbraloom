/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUmbraloomRuntime, type UmbraloomRuntime } from '@umbraloom/engine';
import {
  FakeClock,
  SequentialIdGenerator,
  createTempDirectory,
  type TempDirectory,
} from '@umbraloom/test-kit';
import { createCli } from '../src/cli';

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

function createRunner(home: string) {
  const ids = new SequentialIdGenerator();
  const clock = new FakeClock(new Date('2026-03-01T10:00:00.000Z'));

  return async (args: string[], cwd: string): Promise<string[]> => {
    const start = output.length;
    const program = createCli({
      version: '0.0.0-test',
      clock,
      ids,
      home,
      cwd,
    });
    await program.parseAsync(['node', 'umbraloom', ...args]);
    return output.slice(start);
  };
}

async function createRemoteCore(temp: TempDirectory): Promise<{
  runtime: UmbraloomRuntime;
  path: string;
}> {
  const home = join(temp.path, 'remote-home');
  const path = join(temp.path, 'team-core');
  const runtime = createUmbraloomRuntime({
    home,
    clock: new FakeClock(new Date('2026-03-01T10:00:00.000Z')),
    ids: new SequentialIdGenerator('remote'),
    lockOptions: { timeoutMs: 1000, retryDelayMs: 10 },
  });
  const core = await runtime.coreRegistry.initCore({
    name: 'Team Core',
    type: 'team',
    id: 'team',
    location: path,
  });
  await runtime.knowledge.add(core, {
    kind: 'note',
    title: 'Remote seed',
    content: 'Seed content.',
  });
  return { runtime, path };
}

describe('CLI Core sync workflow', () => {
  it('clones a folder Core and exposes sync status and directional sync', async () => {
    const temp = await createTemp();
    const remote = await createRemoteCore(temp);
    const home = join(temp.path, 'local-home');
    const run = createRunner(home);

    const cloned = await run(['core', 'clone', remote.path], temp.path);
    expect(cloned.join('\n')).toContain('Cloned Core "Team Core" (team)');
    expect(cloned.join('\n')).toContain(join(home, 'cores', 'team'));

    const status = await run(['core', 'sync', '--status'], temp.path);
    expect(status.join('\n')).toContain(`Origin: folder ${remote.path}`);
    expect(status.join('\n')).toContain('Pending conflict: none');

    const synced = await run(['core', 'sync'], temp.path);
    expect(synced.join('\n')).toContain('Synced Core (both;');

    const refresh = await run(['core', 'sync', '--pull'], temp.path);
    expect(refresh.join('\n')).toContain('Synced Core (pull;');

    const push = await run(['core', 'sync', '--push'], temp.path);
    expect(push.join('\n')).toContain('Synced Core (push;');
  });

  it('rejects conflicting sync action flags', async () => {
    const temp = await createTemp();
    const remote = await createRemoteCore(temp);
    const home = join(temp.path, 'local-home');
    const run = createRunner(home);
    await run(['core', 'clone', remote.path], temp.path);

    await expect(run(['core', 'sync', '--pull', '--push'], temp.path)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(run(['core', 'sync', '--status', '--continue'], temp.path)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });
});
