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

describe('CLI stage templates', () => {
  it('shows stages as guidance without active status or gates', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    await mkdir(backend);

    const run = createRunner(home);
    await run(['init', '--mode', 'personal', '--name', 'Personal'], temp.path);
    await run(['project', 'add'], backend);
    await run(['delivery', 'create', 'Order refunds', '--id', 'order-refunds'], backend);
    await run(['delivery', 'use', 'order-refunds'], backend);

    let lines = await run(['stage', 'list'], backend);
    expect(lines.join('\n')).toContain('Stage template for delivery "order-refunds"');
    expect(lines.join('\n')).toContain('1. requirements  Requirements');
    expect(lines.join('\n')).toContain('specs: (none yet)');
    expect(lines.join('\n')).not.toContain('[active]');

    lines = await run(['stage', 'show', 'requirements'], backend);
    expect(lines.join('\n')).toContain('Stage: requirements (1/5)');
    expect(lines.join('\n')).toContain(
      'Template only: no status or gate is tracked for this stage.',
    );
    expect(lines.join('\n')).not.toContain('Gate:');

    lines = await run(['status'], backend);
    expect(lines.join('\n')).toContain(
      'Stage template: requirements → system-analysis → framework → fill → verify (guidance only)',
    );

    await mergeStageSpecs(run, temp, backend);

    lines = await run(['stage', 'list'], backend);
    expect(lines.join('\n')).toContain(
      '1. requirements  Requirements  spec kinds: requirement (all)  specs: req-refunds',
    );
    expect(lines.join('\n')).toContain(
      '2. system-analysis  System Analysis  spec kinds: system-analysis (all)  specs: system-refunds',
    );
    expect(lines.join('\n')).toContain(
      '3. framework  Framework  spec kinds: framework (all)  specs: framework-refunds',
    );
    expect(lines.join('\n')).toContain(
      '4. fill  Fill  spec kinds: implementation (all)  specs: fill-refunds',
    );
    expect(lines.join('\n')).toContain(
      '5. verify  Verify  spec kinds: test-analysis | test-case (any)  specs: test-refunds',
    );
  });

  it('allows replacing the stage template after work exists', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    await mkdir(backend);

    const run = createRunner(home);
    await run(['init', '-p'], temp.path);
    await run(['project', 'add'], backend);
    await run(['delivery', 'create', 'Order refunds', '--id', 'order-refunds'], backend);
    await run(['delivery', 'use', 'order-refunds'], backend);
    await mergeStageSpecs(run, temp, backend);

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
    expect(lines.join('\n')).toContain('Set stage template for delivery "order-refunds"');
    expect(lines.join('\n')).toContain('1. discovery  Discovery');
    expect(lines.join('\n')).toContain('2. delivery  Delivery');

    lines = await run(['stage', 'plan', 'show'], backend);
    expect(lines.join('\n')).toContain('Stage template for delivery "order-refunds"');
    expect(lines.join('\n')).toContain('spec kinds: requirement (all)');

    lines = await run(['stage', 'list'], backend);
    expect(lines.join('\n')).toContain('1. discovery  Discovery');
    expect(lines.join('\n')).toContain('2. delivery  Delivery');
    expect(lines.join('\n')).not.toContain('Current stage:');
    expect(lines.join('\n')).not.toContain('[active]');
  });
});
