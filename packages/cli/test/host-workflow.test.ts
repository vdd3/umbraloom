/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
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

async function writeSkillSource(
  root: string,
  id: string,
  version: string,
  body: string,
): Promise<string> {
  const source = join(root, `${id}-${version}`);
  await mkdir(source, { recursive: true });
  await writeFile(
    join(source, 'module.yaml'),
    [
      'schemaVersion: 1',
      `id: ${id}`,
      `name: ${id}`,
      `version: ${version}`,
      'type: semantic-skill',
      `description: ${id} skill`,
      'capabilities:',
      `  - id: skill.${id}`,
      `    description: ${id} capability`,
      '',
    ].join('\n'),
  );
  await writeFile(
    join(source, 'SKILL.md'),
    ['---', `name: ${id}`, `description: ${id} instructions`, '---', '', body, ''].join('\n'),
  );
  return source;
}

async function setupWorkspace() {
  const temp = await createTemp();
  const home = join(temp.path, 'home');
  const backend = join(temp.path, 'backend');
  const sources = join(temp.path, 'module-sources');
  await mkdir(backend);
  await mkdir(sources);

  const run = createRunner(home);
  await run(['init', '--mode', 'personal', '--name', 'Personal'], temp.path);
  await run(['project', 'add'], backend);
  return { temp, backend, sources, run };
}

describe('CLI host workflow', () => {
  it('lists, installs, inspects, and removes host integrations', async () => {
    const { backend, run } = await setupWorkspace();

    let lines = await run(['host', 'list'], backend);
    expect(lines.join('\n')).toContain('claude-code');
    expect(lines.join('\n')).toContain('codex');
    expect(lines.join('\n')).toContain('qoder');
    expect(lines.join('\n')).toContain('deepseek-harness');

    lines = await run(['host', 'skills'], backend);
    expect(lines.join('\n')).toContain('umbraloom-core-access');
    expect(lines.join('\n')).toContain('umbraloom-sync');

    lines = await run(['host', 'status'], backend);
    expect(lines.join('\n')).toContain('No host integrations are installed in this project.');

    lines = await run(['host', 'install', 'claude-code'], backend);
    expect(lines.join('\n')).toContain('Installed Claude Code integration for this project.');
    expect(lines.join('\n')).toContain(
      'Capability skills: umbraloom-core-access, umbraloom-delivery, umbraloom-memory, umbraloom-sync',
    );
    expect(lines.join('\n')).toContain('Semantic skills: none');

    const statusFile = await readFile(
      join(backend, '.claude', 'commands', 'umbraloom', 'status.md'),
      'utf8',
    );
    expect(statusFile).toContain('umbraloom status');

    lines = await run(['host', 'list'], backend);
    expect(lines.join('\n')).toContain('* claude-code');

    lines = await run(['host', 'status'], backend);
    expect(lines.join('\n')).toContain('Host: claude-code (Claude Code)');
    expect(lines.join('\n')).toContain('.claude/commands/umbraloom');

    lines = await run(['host', 'status', 'codex'], backend);
    expect(lines.join('\n')).toContain('Codex integration is not installed in this project.');

    lines = await run(['host', 'install', 'codex'], backend);
    expect(lines.join('\n')).toContain('Installed Codex integration for this project.');
    const codexStatus = await readFile(
      join(backend, '.agents', 'skills', 'umbraloom-status', 'SKILL.md'),
      'utf8',
    );
    expect(codexStatus).toContain('name: "umbraloom-status"');

    lines = await run(['host', 'status', 'codex'], backend);
    expect(lines.join('\n')).toContain('Host: codex (Codex)');

    lines = await run(['host', 'remove', 'claude-code'], backend);
    expect(lines.join('\n')).toContain('Removed Claude Code integration from this project.');
    lines = await run(['host', 'status'], backend);
    expect(lines.join('\n')).not.toContain('Host: claude-code');
    expect(lines.join('\n')).toContain('Host: codex (Codex)');
  });

  it('installs Qoder and DeepSeek Harness integrations', async () => {
    const { backend, run } = await setupWorkspace();

    let lines = await run(['host', 'install', 'qoder'], backend);
    expect(lines.join('\n')).toContain('Installed Qoder integration for this project.');
    const qoderCommand = await readFile(
      join(backend, '.qoder', 'commands', 'umbraloom', 'status.md'),
      'utf8',
    );
    expect(qoderCommand).toContain('name: "umbraloom-status"');
    expect(qoderCommand).toContain('umbraloom status');

    lines = await run(['host', 'install', 'deepseek-harness'], backend);
    expect(lines.join('\n')).toContain('Installed DeepSeek Harness integration for this project.');
    const deepseekSkill = await readFile(
      join(backend, '.dsh', 'skills', 'umbraloom-status', 'SKILL.md'),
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
  });

  it('syncs semantic skill versions from the selected delivery pins', async () => {
    const { backend, sources, run } = await setupWorkspace();
    const v1 = await writeSkillSource(sources, 'order-skill', '0.1.0', 'Version one instructions.');
    const v2 = await writeSkillSource(sources, 'order-skill', '0.2.0', 'Version two instructions.');

    await run(['module', 'install', v1], backend);
    await run(['module', 'install', v2], backend);
    await run(['delivery', 'create', 'Order refunds'], backend);
    await run(['module', 'pin', 'order-skill', '0.2.0'], backend);

    let lines = await run(['host', 'install', 'claude-code'], backend);
    expect(lines.join('\n')).toContain('Semantic skills: order-skill@0.2.0');

    const skillFile = await readFile(
      join(backend, '.claude', 'skills', 'order-skill', 'SKILL.md'),
      'utf8',
    );
    expect(skillFile).toContain('Version two instructions.');

    lines = await run(['host', 'status'], backend);
    expect(lines.join('\n')).toContain('order-skill@0.2.0 -> .claude/skills/order-skill');

    await run(['module', 'disable', 'order-skill'], backend);
    lines = await run(['host', 'install', 'claude-code'], backend);
    expect(lines.join('\n')).toContain('Semantic skills: none');
    lines = await run(['host', 'status'], backend);
    expect(lines.join('\n')).toContain('Semantic skills:\n  (none)');
  });
});
