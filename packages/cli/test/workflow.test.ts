/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeClock,
  SequentialIdGenerator,
  createTempDirectory,
  type TempDirectory,
} from '@umbraloom/test-kit';
import { createCli } from '../src/cli';

const directories: TempDirectory[] = [];

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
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

async function runCli(args: string[], home: string, cwd: string): Promise<void> {
  const program = createCli({
    version: '0.0.0-test',
    clock: new FakeClock(new Date('2026-02-03T04:05:06.000Z')),
    ids: new SequentialIdGenerator(),
    home,
    cwd,
  });
  await program.parseAsync(['node', 'umbraloom', ...args]);
}

describe('CLI workflow without Git', () => {
  it('initializes a personal Core and attaches a project', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const project = join(temp.path, 'project-a');
    await mkdir(project);

    await runCli(['init', '--mode', 'personal', '--name', 'Personal'], home, project);

    expect(await readFile(join(home, 'cores', 'personal', 'core.yaml'), 'utf8')).toContain(
      'type: personal',
    );
    await expect(stat(join(project, '.git'))).rejects.toMatchObject({ code: 'ENOENT' });

    await runCli(['project', 'add'], home, project);

    const pointer = await readFile(join(project, '.umbraloom', 'project.yaml'), 'utf8');
    expect(pointer).toContain('coreId: personal');
    expect(pointer).toContain('projectId: project-a');
    await runCli(['project', 'list'], home, project);
  });

  it('creates a team Core, joins it from another local index, and attaches a project', async () => {
    const temp = await createTemp();
    const homeA = join(temp.path, 'home-a');
    const homeB = join(temp.path, 'home-b');
    const shared = join(temp.path, 'shared-core');
    const project = join(temp.path, 'service');
    await mkdir(project);

    await runCli(
      ['init', '--mode', 'team', '--name', 'Acme', '--location', shared],
      homeA,
      temp.path,
    );

    expect(await readFile(join(shared, 'core.yaml'), 'utf8')).toContain('id: acme');

    await runCli(['core', 'join', shared], homeB, project);
    await runCli(['project', 'add'], homeB, project);

    const pointer = await readFile(join(project, '.umbraloom', 'project.yaml'), 'utf8');
    expect(pointer).toContain('coreId: acme');
    expect(pointer).toContain('projectId: service');

    await runCli(['core', 'list'], homeB, project);
    await runCli(['project', 'list'], homeB, project);
    await expect(stat(join(project, '.git'))).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
