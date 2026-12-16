/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FakeClock,
  SequentialIdGenerator,
  createTempDirectory,
  type TempDirectory,
} from '@umbraloom/test-kit';
import { createUmbraloomRuntime } from '../src';

const directories: TempDirectory[] = [];
const git = promisify(execFile);
const date = new Date('2026-03-01T10:00:00.000Z');

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

async function runGit(args: readonly string[], cwd?: string): Promise<void> {
  await git('git', [...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
}

describe('Core Git transport', () => {
  it('clones a bare Git Core repo and pushes local records as a commit', async () => {
    const temp = await createTempDirectory();
    directories.push(temp);
    const remoteHome = join(temp.path, 'remote-home');
    const localHome = join(temp.path, 'local-home');
    const worktree = join(temp.path, 'team-worktree');
    const bare = join(temp.path, 'team.git');
    const remoteRuntime = createUmbraloomRuntime({
      home: remoteHome,
      clock: new FakeClock(date),
      ids: new SequentialIdGenerator('remote'),
      lockOptions: { timeoutMs: 1000, retryDelayMs: 10 },
    });
    const remoteCore = await remoteRuntime.coreRegistry.initCore({
      name: 'Git Team Core',
      type: 'team',
      id: 'team',
      location: worktree,
    });
    await remoteRuntime.knowledge.add(remoteCore, {
      kind: 'note',
      title: 'Remote seed',
      content: 'Seed content.',
    });

    await runGit(['init', '--quiet'], worktree);
    await writeFile(join(worktree, '.gitignore'), '.locks/\n', 'utf8');
    await runGit(['add', '-A'], worktree);
    await runGit(
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.com',
        'commit',
        '--quiet',
        '-m',
        'seed',
      ],
      worktree,
    );
    await runGit(['clone', '--bare', '--quiet', worktree, bare]);

    const localRuntime = createUmbraloomRuntime({
      home: localHome,
      clock: new FakeClock(date),
      ids: new SequentialIdGenerator('local'),
      lockOptions: { timeoutMs: 1000, retryDelayMs: 10 },
    });
    const cloned = await localRuntime.coreSync.clone({
      remote: bare,
      transport: 'git',
    });
    expect(cloned.state.origin).toEqual({ transport: 'git', location: bare });

    const localEntry = await localRuntime.knowledge.add(cloned.core, {
      kind: 'note',
      title: 'Local over Git',
      content: 'Pushed by the Git transport.',
    });
    const result = await localRuntime.coreSync.sync('team');
    expect(result).toMatchObject({ status: 'synced', mode: 'both' });

    const { stdout } = await git(
      'git',
      ['-C', bare, 'show', `HEAD:knowledge/${localEntry.id}.yaml`],
      {
        encoding: 'utf8',
      },
    );
    expect(stdout).toContain('Pushed by the Git transport.');
  });
});
