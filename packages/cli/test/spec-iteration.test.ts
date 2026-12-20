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

describe('CLI Core-led iteration', () => {
  it('shows basis, stale specs, and impact after a requirement changes', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    await mkdir(backend);

    const run = createRunner(home);
    await run(['init', '-p'], temp.path);
    await run(['project', 'add'], backend);
    await run(['delivery', 'create', 'Order refunds', '--id', 'order-refunds'], backend);
    await run(['delivery', 'use', 'order-refunds'], backend);

    const initialFile = join(temp.path, 'initial.yaml');
    await writeFile(
      initialFile,
      [
        'title: Add requirement and analysis',
        'description: Initial Core basis.',
        'targets:',
        '  - action: add',
        '    specId: system-refunds',
        '    title: Refund system analysis',
        '    kind: system-analysis',
        '    scope:',
        '      type: delivery',
        '      deliveryId: order-refunds',
        '    content: Initial system analysis.',
        '    basis:',
        '      - type: spec',
        '        id: req-refunds',
        '  - action: add',
        '    specId: req-refunds',
        '    title: Refund requirements',
        '    kind: requirement',
        '    scope:',
        '      type: delivery',
        '      deliveryId: order-refunds',
        '    content: Initial requirement.',
        '',
      ].join('\n'),
    );
    await run(['change', 'create', '--file', initialFile, '--id', 'add-core-specs'], backend);
    await run(['change', 'apply', 'add-core-specs'], backend);
    await run(['change', 'verify', 'add-core-specs'], backend);

    let lines = await run(['spec', 'show', 'system-refunds'], backend);
    expect(lines.join('\n')).toContain('spec:req-refunds@v1  current');
    expect(lines.join('\n')).toContain('Freshness: current');

    const reviseFile = join(temp.path, 'revise.yaml');
    await writeFile(
      reviseFile,
      [
        'title: Revise requirement',
        'targets:',
        '  - action: update',
        '    specId: req-refunds',
        '    baseVersion: 1',
        '    content: Revised requirement.',
        '',
      ].join('\n'),
    );
    await run(['change', 'create', '--file', reviseFile, '--id', 'revise-requirement'], backend);
    await run(['change', 'apply', 'revise-requirement'], backend);
    lines = await run(['change', 'verify', 'revise-requirement'], backend);
    expect(lines.join('\n')).toContain('Stale specs (advisory');

    lines = await run(['spec', 'show', 'system-refunds'], backend);
    expect(lines.join('\n')).toContain('Freshness: stale');
    expect(lines.join('\n')).toContain('moved from version 1 to 2');

    lines = await run(['spec', 'stale', '--delivery', 'order-refunds'], backend);
    expect(lines.join('\n')).toContain('system-refunds  v1  [system-analysis]');

    lines = await run(['spec', 'impact', 'req-refunds'], backend);
    expect(lines.join('\n')).toContain('system-refunds  v1  [system-analysis]');
    expect(lines.join('\n')).toContain('direct');
  });
});
