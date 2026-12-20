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

describe('CLI business logic workflow', () => {
  it('initializes, shows, and updates overall business logic', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    await mkdir(backend);

    const run = createRunner(home);
    await run(['init', '-p'], temp.path);
    await run(['project', 'add'], backend);
    await run(['delivery', 'create', 'Order refunds', '--id', 'order-refunds'], backend);

    let lines = await run(['business', 'show'], backend);
    expect(lines.join('\n')).toContain('No business logic has been recorded');

    const baselineFile = join(temp.path, 'business-baseline.yaml');
    await writeFile(
      baselineFile,
      [
        'schemaVersion: 1',
        'baseVersion: null',
        'source: initialization',
        'deliveryId: null',
        'projectIds:',
        '  - backend',
        'operations:',
        '  - op: add',
        '    rule:',
        '      id: refund-window',
        '      kind: rule',
        '      title: Refund window',
        '      content: Refunds are allowed within 7 days.',
        '      summary: Refund window is 7 days.',
        '      projectIds:',
        '        - backend',
        '',
      ].join('\n'),
    );

    lines = await run(['business', 'apply', '--file', baselineFile], backend);
    expect(lines.join('\n')).toContain('Applied business logic v1');

    lines = await run(['business', 'show'], backend);
    let shown = lines.join('\n');
    expect(shown).toContain('Business logic: v1');
    expect(shown).toContain('Source: initialization');
    expect(shown).toContain('Project backend: initialized');
    expect(shown).toContain('- refund-window [rule] Refund window');
    expect(shown).toContain('summary: Refund window is 7 days.');

    const deltaFile = join(temp.path, 'business-delta.yaml');
    await writeFile(
      deltaFile,
      [
        'schemaVersion: 1',
        'baseVersion: 1',
        'source: delivery',
        'deliveryId: order-refunds',
        'projectIds:',
        '  - backend',
        'operations:',
        '  - op: update',
        '    ruleId: refund-window',
        '    content: Refunds are allowed within 14 days.',
        '    summary: Refund window is 14 days.',
        '',
      ].join('\n'),
    );

    lines = await run(['business', 'apply', '--file', deltaFile], backend);
    expect(lines.join('\n')).toContain('Applied business logic v2');

    lines = await run(['business', 'show'], backend);
    shown = lines.join('\n');
    expect(shown).toContain('Business logic: v2');
    expect(shown).toContain('Source: delivery (order-refunds)');
    expect(shown).toContain('content: Refunds are allowed within 14 days.');
  });
});
