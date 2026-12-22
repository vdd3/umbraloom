/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, readFile } from 'node:fs/promises';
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

function createRunner(home: string, userHome: string) {
  const ids = new SequentialIdGenerator();
  const clock = new FakeClock(new Date('2026-03-01T10:00:00.000Z'));

  return async (args: string[], cwd: string): Promise<string[]> => {
    const start = output.length;
    const program = createCli({
      version: '0.0.0-test',
      clock,
      ids,
      home,
      userHome,
      cwd,
    });
    await program.parseAsync(['node', 'umbraloom', ...args]);
    return output.slice(start);
  };
}

async function setupWorkspace() {
  const temp = await createTemp();
  const home = join(temp.path, 'home');
  const userHome = join(temp.path, 'user-home');
  const project = join(temp.path, 'project');
  await mkdir(userHome);
  await mkdir(project);
  return { temp, home, userHome, project, run: createRunner(home, userHome) };
}

describe('CLI project-level host initialization', () => {
  it('initializes project-level host content for a globally installed host', async () => {
    const { project, run } = await setupWorkspace();
    await run(['host', 'install', 'claude-code'], project);

    const lines = await run(['host', 'init', 'claude-code'], project);
    expect(lines.join('\n')).toContain('Installed Claude Code project integration');

    expect(
      await readFile(join(project, '.claude', 'commands', 'umbraloom', 'status.md'), 'utf8'),
    ).toContain('umbraloom status');
    expect(
      await readFile(join(project, '.claude', 'skills', 'umbraloom-guide', 'SKILL.md'), 'utf8'),
    ).toContain('umbraloom business show');
    expect(
      await readFile(join(project, '.umbraloom', 'hosts', 'claude-code.yaml'), 'utf8'),
    ).toContain('path: .claude/commands/umbraloom');
  });

  it('initializes all globally installed hosts with --all', async () => {
    const { project, run } = await setupWorkspace();
    await run(['host', 'install', 'cursor'], project);
    await run(['host', 'install', 'windsurf'], project);

    const lines = await run(['host', 'init', '--all'], project);
    expect(lines.join('\n')).toContain('Installed Cursor project integration');
    expect(lines.join('\n')).toContain('Installed Windsurf project integration');

    expect(
      await readFile(join(project, '.cursor', 'skills', 'umbraloom-guide', 'SKILL.md'), 'utf8'),
    ).toContain('umbraloom status');
    expect(
      await readFile(join(project, '.windsurf', 'skills', 'umbraloom-guide', 'SKILL.md'), 'utf8'),
    ).toContain('umbraloom status');
  });

  it('guides the user to install a host globally before project initialization', async () => {
    const { project, run } = await setupWorkspace();
    const error = await run(['host', 'init', 'cursor'], project).then(
      () => null,
      (caught: unknown) => caught,
    );

    expect(error).toMatchObject({ code: 'HOST_NOT_INSTALLED' });
    expect((error as { hint?: string }).hint).toContain('umbraloom host install cursor');
  });

  it('uses the attached project root from a nested directory', async () => {
    const { project, run } = await setupWorkspace();
    await run(['init', '-p'], project);
    await run(['project', 'add'], project);
    await run(['host', 'install', 'claude-code'], project);
    const nested = join(project, 'nested');
    await mkdir(nested);

    await run(['host', 'init', 'claude-code'], nested);

    expect(
      await readFile(join(project, '.claude', 'skills', 'umbraloom-guide', 'SKILL.md'), 'utf8'),
    ).toContain('umbraloom status');
    await expect(
      readFile(join(nested, '.claude', 'skills', 'umbraloom-guide', 'SKILL.md'), 'utf8'),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('initializes project-level host content through init --host', async () => {
    const { project, run } = await setupWorkspace();
    await run(['host', 'install', 'claude-code'], project);

    const lines = await run(['init', '-p', '--host', 'claude-code'], project);
    expect(lines.join('\n')).toContain('Created personal Core');
    expect(lines.join('\n')).toContain('Installed Claude Code project integration');
    expect(
      await readFile(join(project, '.claude', 'skills', 'umbraloom-guide', 'SKILL.md'), 'utf8'),
    ).toContain('umbraloom status');
  });
});
