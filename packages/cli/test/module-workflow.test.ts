/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, writeFile } from 'node:fs/promises';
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

async function writeModuleSource(
  root: string,
  id: string,
  version: string,
  capabilityId: string,
  description: string,
): Promise<string> {
  const source = join(root, `${id}-${version}`);
  await mkdir(join(source, 'assets'), { recursive: true });
  await writeFile(
    join(source, 'module.yaml'),
    [
      'schemaVersion: 1',
      `id: ${id}`,
      `name: ${id}`,
      `version: ${version}`,
      'type: semantic-skill',
      `description: Module ${version}`,
      'capabilities:',
      `  - id: ${capabilityId}`,
      `    description: ${description}`,
      '',
    ].join('\n'),
  );
  await writeFile(
    join(source, 'SKILL.md'),
    [
      '---',
      `name: ${id}`,
      `description: ${id} instructions`,
      '---',
      '',
      `Follow the ${id} instructions.`,
      '',
    ].join('\n'),
  );
  await writeFile(join(source, 'assets', 'prompt.md'), `prompt ${version}`);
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
  await run(['delivery', 'create', 'Order refunds'], backend);
  return { temp, backend, sources, run };
}

describe('CLI module workflow', () => {
  it('installs modules, exposes capabilities, and pins module versions on a delivery', async () => {
    const { backend, sources, run } = await setupWorkspace();
    const source = await writeModuleSource(
      sources,
      'order-skill',
      '0.1.0',
      'skill.order',
      'Order handling',
    );

    let lines = await run(['module', 'install', source], backend);
    expect(lines.join('\n')).toContain('enabled as active version');

    lines = await run(['module', 'list'], backend);
    expect(lines.join('\n')).toContain('* order-skill  enabled  active: 0.1.0');

    lines = await run(['module', 'show', 'order-skill', '0.1.0'], backend);
    expect(lines.join('\n')).toContain('Selected version: 0.1.0');
    expect(lines.join('\n')).toContain('skill.order: Order handling');

    lines = await run(['module', 'capabilities'], backend);
    expect(lines.join('\n')).toContain('skill.order  order-skill@0.1.0');

    lines = await run(['module', 'pin', 'order-skill', '0.1.0'], backend);
    expect(lines.join('\n')).toContain(
      'Pinned module "order-skill@0.1.0" to delivery "order-refunds"',
    );

    lines = await run(['delivery', 'show', 'order-refunds'], backend);
    expect(lines.join('\n')).toContain('  order-skill@0.1.0');

    lines = await run(['status'], backend);
    expect(lines.join('\n')).toContain('Modules: order-skill@0.1.0');

    lines = await run(['module', 'unpin', 'order-skill'], backend);
    expect(lines.join('\n')).toContain('Unpinned module "order-skill"');

    lines = await run(['delivery', 'show', 'order-refunds'], backend);
    expect(lines.join('\n')).toContain('Modules: none');
  });

  it('switches enabled versions and removes installed versions', async () => {
    const { backend, sources, run } = await setupWorkspace();
    const v1 = await writeModuleSource(sources, 'order-skill', '0.1.0', 'skill.v1', 'Version one');
    const v2 = await writeModuleSource(sources, 'order-skill', '0.2.0', 'skill.v2', 'Version two');

    await run(['module', 'install', v1], backend);
    let lines = await run(['module', 'install', v2], backend);
    expect(lines.join('\n')).toContain('active version remains 0.1.0');

    lines = await run(['module', 'enable', 'order-skill', '0.2.0'], backend);
    expect(lines.join('\n')).toContain('Enabled module "order-skill" at version 0.2.0');

    lines = await run(['module', 'capabilities'], backend);
    expect(lines.join('\n')).toContain('skill.v2  order-skill@0.2.0');

    lines = await run(['module', 'disable', 'order-skill'], backend);
    expect(lines.join('\n')).toContain('Disabled module "order-skill"');

    lines = await run(['module', 'capabilities'], backend);
    expect(lines.join('\n')).toContain('No capabilities are enabled.');

    lines = await run(['module', 'remove', 'order-skill', '0.1.0'], backend);
    expect(lines.join('\n')).toContain('Removed module "order-skill" version 0.1.0');

    lines = await run(['module', 'list'], backend);
    expect(lines.join('\n')).not.toContain('0.1.0');

    await run(['module', 'remove', 'order-skill'], backend);
    lines = await run(['module', 'list'], backend);
    expect(lines.join('\n')).toContain('No modules are installed.');
  });

  it('requires a pinned module version to be installed', async () => {
    const { backend, sources, run } = await setupWorkspace();
    const source = await writeModuleSource(
      sources,
      'order-skill',
      '0.1.0',
      'skill.order',
      'Order handling',
    );
    await run(['module', 'install', source], backend);

    await expect(run(['module', 'pin', 'order-skill', '9.9.9'], backend)).rejects.toMatchObject({
      code: 'MODULE_VERSION_NOT_FOUND',
    });
  });
});
