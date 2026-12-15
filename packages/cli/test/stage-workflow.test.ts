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

async function archiveStageSpecs(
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
      '    specId: design-refunds',
      '    title: Refund design',
      '    kind: design',
      '    scope:',
      '      type: delivery',
      '      deliveryId: order-refunds',
      '    content: Refund design.',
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
      '    specId: verify-refunds',
      '    title: Refund verification',
      '    kind: verification',
      '    scope:',
      '      type: delivery',
      '      deliveryId: order-refunds',
      '    content: Refund verification.',
      '',
    ].join('\n'),
  );

  const created = await run(['change', 'create', '--file', changeFile], cwd);
  expect(created.join('\n')).toContain('add-delivery-stage-specs');
  for (const action of ['approve', 'apply', 'verify', 'archive']) {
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
    expect(lines.join('\n')).toContain('No spec of kind "requirement" exists for this delivery');

    lines = await run(['status'], backend);
    expect(lines.join('\n')).toContain('Stage: requirements (1/5) [active]');

    await expect(run(['stage', 'next'], backend)).rejects.toMatchObject({
      code: 'STAGE_GATE_BLOCKED',
    });

    await archiveStageSpecs(run, temp, backend);

    lines = await run(['stage', 'show'], backend);
    expect(lines.join('\n')).toContain('Gate: ready');
    expect(lines.join('\n')).toContain('Specs: req-refunds');

    lines = await run(['stage', 'next'], backend);
    expect(lines.join('\n')).toContain(
      'Completed stage "requirements"; current stage is "design".',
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

    lines = await run(['stage', 'reopen', 'design'], backend);
    expect(lines.join('\n')).toContain(
      'Reopened stage "design"; reset stages: design, framework, fill, verify.',
    );

    lines = await run(['stage', 'list'], backend);
    expect(lines.join('\n')).toContain('Current stage: design (2/5)');
    expect(lines.join('\n')).toContain('> 2. design  Design  [active]');
    expect(lines.join('\n')).toContain('3. framework  Framework  [pending]');

    lines = await run(['stage', 'show', 'design'], backend);
    expect(lines.join('\n')).toContain('Status: active');
    expect(lines.join('\n')).toContain('Gate: ready');
  });
});
