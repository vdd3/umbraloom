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
  const backend = join(temp.path, 'backend');
  await mkdir(backend);
  await mkdir(userHome);

  const run = createRunner(home, userHome);
  await run(['init', '--mode', 'personal', '--name', 'Personal'], temp.path);
  await run(['project', 'add'], backend);
  return { temp, backend, userHome, run };
}

describe('CLI host workflow', () => {
  it('lists, installs, inspects, and removes global host integrations', async () => {
    const { backend, userHome, run } = await setupWorkspace();

    let lines = await run(['host', 'list'], backend);
    expect(lines.join('\n')).toContain('claude-code');
    expect(lines.join('\n')).toContain('codex');
    expect(lines.join('\n')).toContain('qoder');
    expect(lines.join('\n')).toContain('deepseek-harness');
    expect(lines.join('\n')).toContain('cursor');
    expect(lines.join('\n')).toContain('copilot-cli');
    expect(lines.join('\n')).toContain('gemini-cli');
    expect(lines.join('\n')).toContain('windsurf');
    expect(lines.join('\n')).toContain('opencode');
    expect(lines.join('\n')).toContain('kiro');
    expect(lines.join('\n')).toContain('junie');
    expect(lines.join('\n')).toContain('factory-droid');

    lines = await run(['host', 'skills'], backend);
    expect(lines.join('\n')).toContain('umbraloom-preflight');
    expect(lines.join('\n')).toContain('umbraloom-core-access');
    expect(lines.join('\n')).toContain('umbraloom-sync');

    lines = await run(['host', 'status'], backend);
    expect(lines.join('\n')).toContain('No host integrations are installed.');

    lines = await run(['host', 'install', 'claude-code'], backend);
    expect(lines.join('\n')).toContain('Installed Claude Code integration globally.');
    expect(lines.join('\n')).toContain(
      'Capability skills: umbraloom-core-access, umbraloom-delivery, umbraloom-guide, umbraloom-memory, umbraloom-preflight, umbraloom-sync',
    );

    const statusFile = await readFile(
      join(userHome, '.claude', 'commands', 'umbraloom', 'status.md'),
      'utf8',
    );
    expect(statusFile).toContain('umbraloom status');

    lines = await run(['host', 'list'], backend);
    expect(lines.join('\n')).toContain('* claude-code');

    lines = await run(['host', 'status'], backend);
    expect(lines.join('\n')).toContain('Host: claude-code (Claude Code)');
    expect(lines.join('\n')).toContain('.claude/commands/umbraloom');

    lines = await run(['host', 'status', 'codex'], backend);
    expect(lines.join('\n')).toContain('Codex integration is not installed.');

    lines = await run(['host', 'install', 'codex'], backend);
    expect(lines.join('\n')).toContain('Installed Codex integration globally.');
    const codexStatus = await readFile(
      join(userHome, '.agents', 'skills', 'umbraloom-status', 'SKILL.md'),
      'utf8',
    );
    expect(codexStatus).toContain('name: "umbraloom-status"');

    lines = await run(['host', 'status', 'codex'], backend);
    expect(lines.join('\n')).toContain('Host: codex (Codex)');

    lines = await run(['host', 'remove', 'claude-code'], backend);
    expect(lines.join('\n')).toContain('Removed Claude Code integration.');
    lines = await run(['host', 'status'], backend);
    expect(lines.join('\n')).not.toContain('Host: claude-code');
    expect(lines.join('\n')).toContain('Host: codex (Codex)');
  });

  it('installs Qoder and DeepSeek Harness integrations globally', async () => {
    const { backend, userHome, run } = await setupWorkspace();

    let lines = await run(['host', 'install', 'qoder'], backend);
    expect(lines.join('\n')).toContain('Installed Qoder integration globally.');
    const qoderCommand = await readFile(
      join(userHome, '.qoder', 'commands', 'umbraloom', 'status.md'),
      'utf8',
    );
    expect(qoderCommand).toContain('name: "umbraloom-status"');
    expect(qoderCommand).toContain('umbraloom status');

    lines = await run(['host', 'install', 'deepseek-harness'], backend);
    expect(lines.join('\n')).toContain('Installed DeepSeek Harness integration globally.');
    const deepseekSkill = await readFile(
      join(userHome, '.dsh', 'skills', 'umbraloom-status', 'SKILL.md'),
      'utf8',
    );
    expect(deepseekSkill).toContain('name: "umbraloom-status"');
    expect(deepseekSkill).toContain('disable-model-invocation: true');
    expect(deepseekSkill).toContain('user-invocable: true');

    lines = await run(['host', 'list'], backend);
    expect(lines.join('\n')).toContain('* qoder');
    expect(lines.join('\n')).toContain('* deepseek-harness');

    lines = await run(['host', 'status', 'deepseek-harness'], backend);
    expect(lines.join('\n')).toContain('Host: deepseek-harness (DeepSeek Harness)');

    lines = await run(['host', 'install', 'cursor'], backend);
    expect(lines.join('\n')).toContain('Installed Cursor integration globally.');
    const cursorGuide = await readFile(
      join(userHome, '.cursor', 'skills', 'umbraloom-guide', 'SKILL.md'),
      'utf8',
    );
    expect(cursorGuide).toContain('umbraloom status');
    expect(cursorGuide).toContain('umbraloom business show');
  });

  it('installs a host integration without a Core or project', async () => {
    const temp = await createTemp();
    const userHome = join(temp.path, 'user-home');
    await mkdir(userHome);
    const run = createRunner(join(temp.path, 'home'), userHome);

    const lines = await run(['host', 'install', 'claude-code'], temp.path);
    expect(lines.join('\n')).toContain('Installed Claude Code integration globally.');
    const statusFile = await readFile(
      join(userHome, '.claude', 'commands', 'umbraloom', 'setup.md'),
      'utf8',
    );
    expect(statusFile).toContain('umbraloom project add');
  });
});
