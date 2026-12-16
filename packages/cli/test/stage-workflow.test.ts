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

async function mergeStageSpecs(
  run: (args: string[], cwd: string) => Promise<string[]>,
  temp: TempDirectory,
  cwd: string,
): Promise<void> {
  const changeFile = join(temp.path, 'stage-specs.yaml');
  await writeFile(
    changeFile,
    [
      'title: Add delivery stage specs',
      'targets:',
      '  - action: add',
      '    specId: req-refunds',
      '    title: Refund requirements',
      '    kind: requirement',
      '    scope:',
      '      type: delivery',
      '      deliveryId: order-refunds',
      '    content: Refund requirements.',
      '  - action: add',
      '    specId: system-refunds',
      '    title: Refund system analysis',
      '    kind: system-analysis',
      '    scope:',
      '      type: delivery',
      '      deliveryId: order-refunds',
      '    content: Refund system analysis.',
      '  - action: add',
      '    specId: framework-refunds',
      '    title: Refund framework',
      '    kind: framework',
      '    scope:',
      '      type: delivery',
      '      deliveryId: order-refunds',
      '    content: Refund framework.',
      '  - action: add',
      '    specId: fill-refunds',
      '    title: Refund fill',
      '    kind: implementation',
      '    scope:',
      '      type: delivery',
      '      deliveryId: order-refunds',
      '    content: Refund fill.',
      '  - action: add',
      '    specId: test-refunds',
      '    title: Refund test analysis',
      '    kind: test-analysis',
      '    scope:',
      '      type: delivery',
      '      deliveryId: order-refunds',
      '    content: Refund test analysis.',
      '',
    ].join('\n'),
  );

  const created = await run(['change', 'create', '--file', changeFile], cwd);
  expect(created.join('\n')).toContain('add-delivery-stage-specs');
  for (const action of ['apply', 'verify']) {
    await run(['change', action, 'add-delivery-stage-specs'], cwd);
  }
}

describe('CLI stage workflow', () => {
  it('inspects, advances, gates, and re-enters stages', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    await mkdir(backend);

    const run = createRunner(home);
    await run(['init', '--mode', 'personal', '--name', 'Personal'], temp.path);
    await run(['project', 'add'], backend);
    await run(['delivery', 'create', 'Order refunds', '--id', 'order-refunds'], backend);

    let lines = await run(['stage', 'list'], backend);
    expect(lines.join('\n')).toContain('Stage workflow for delivery "order-refunds"');
    expect(lines.join('\n')).toContain('Current stage: requirements (1/5)');
    expect(lines.join('\n')).toContain('> 1. requirements  Requirements  [active]');

    lines = await run(['stage', 'show'], backend);
    expect(lines.join('\n')).toContain('Stage: requirements (1/5)');
    expect(lines.join('\n')).toContain('Gate: blocked');
    expect(lines.join('\n')).toContain('Missing specs for kinds: requirement');

    lines = await run(['status'], backend);
    expect(lines.join('\n')).toContain('Stage: requirements (1/5) [active]');

    await expect(run(['stage', 'next'], backend)).rejects.toMatchObject({
      code: 'STAGE_GATE_BLOCKED',
    });

    await mergeStageSpecs(run, temp, backend);

    lines = await run(['stage', 'show'], backend);
    expect(lines.join('\n')).toContain('Gate: ready');
    expect(lines.join('\n')).toContain('Specs: req-refunds');

    lines = await run(['stage', 'next'], backend);
    expect(lines.join('\n')).toContain(
      'Completed stage "requirements"; current stage is "system-analysis".',
    );

    await expect(run(['stage', 'reopen', 'fill'], backend)).rejects.toMatchObject({
      code: 'STAGE_REENTRY_INVALID',
    });

    for (let index = 0; index < 4; index += 1) {
      await run(['stage', 'next'], backend);
    }

    lines = await run(['stage', 'list'], backend);
    expect(lines.join('\n')).toContain('Current stage: none (5/5 done)');

    lines = await run(['stage', 'show'], backend);
    expect(lines.join('\n')).toContain('All stages are done for delivery "order-refunds".');

    lines = await run(['stage', 'reopen', 'system-analysis'], backend);
    expect(lines.join('\n')).toContain(
      'Reopened stage "system-analysis"; reset stages: system-analysis, framework, fill, verify.',
    );

    lines = await run(['stage', 'list'], backend);
    expect(lines.join('\n')).toContain('Current stage: system-analysis (2/5)');
    expect(lines.join('\n')).toContain('> 2. system-analysis  System Analysis  [active]');
    expect(lines.join('\n')).toContain('3. framework  Framework  [pending]');

    lines = await run(['stage', 'show', 'system-analysis'], backend);
    expect(lines.join('\n')).toContain('Status: active');
    expect(lines.join('\n')).toContain('Gate: ready');
  });

  it('sets and shows a custom stage plan before work starts', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    await mkdir(backend);

    const run = createRunner(home);
    await run(['init', '-p'], temp.path);
    await run(['project', 'add'], backend);
    await run(['delivery', 'create', 'Order refunds', '--id', 'order-refunds'], backend);

    const planFile = join(temp.path, 'plan.yaml');
    await writeFile(
      planFile,
      [
        'schemaVersion: 2',
        'stages:',
        '  - id: discovery',
        '    title: Discovery',
        '    description: Understand the requirement.',
        '    specKinds:',
        '      - requirement',
        '    specKindMode: all',
        '  - id: delivery',
        '    title: Delivery',
        '    description: Implement the requirement.',
        '    specKinds:',
        '      - implementation',
        '    specKindMode: all',
        '',
      ].join('\n'),
    );

    let lines = await run(['stage', 'plan', 'set', 'order-refunds', '-f', planFile], backend);
    expect(lines.join('\n')).toContain('Set stage plan for delivery "order-refunds"');
    expect(lines.join('\n')).toContain('1. discovery  Discovery');
    expect(lines.join('\n')).toContain('2. delivery  Delivery');

    lines = await run(['stage', 'plan', 'show'], backend);
    expect(lines.join('\n')).toContain('Stage plan for delivery "order-refunds"');
    expect(lines.join('\n')).toContain('spec kinds: requirement (all)');

    lines = await run(['stage', 'list'], backend);
    expect(lines.join('\n')).toContain('Current stage: discovery (1/2)');
    expect(lines.join('\n')).toContain('> 1. discovery  Discovery  [active]');
    expect(lines.join('\n')).toContain('2. delivery  Delivery  [pending]');
  });
});
