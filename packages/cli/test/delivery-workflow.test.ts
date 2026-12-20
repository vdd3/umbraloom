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

async function setupProject(run: (args: string[], cwd: string) => Promise<string[]>, path: string) {
  await mkdir(path, { recursive: true });
  await run(['project', 'add'], path);
}

async function markWorkflowComplete(home: string, deliveryId: string): Promise<void> {
  const directory = join(home, 'cores', 'personal', 'deliveries', deliveryId);
  await mkdir(directory, { recursive: true });
  await writeFile(
    join(directory, 'workflow.yaml'),
    [
      'schemaVersion: 2',
      `deliveryId: ${deliveryId}`,
      'stages:',
      '  - id: requirements',
      '    title: Requirements',
      '    specKinds:',
      '      - requirement',
      '    status: done',
      '  - id: verify',
      '    title: Verify',
      '    specKinds:',
      '      - test-analysis',
      '      - test-case',
      '    specKindMode: any',
      '    status: done',
      '',
    ].join('\n'),
  );
}

describe('CLI delivery workflow', () => {
  it('runs the delivery change lifecycle with CLI commands only', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    const frontend = join(temp.path, 'frontend');
    await mkdir(backend);
    await mkdir(frontend);

    const run = createRunner(home);
    await run(['init', '--mode', 'personal', '--name', 'Personal'], temp.path);
    await setupProject(run, backend);
    await setupProject(run, frontend);

    const deliveryOutput = await run(
      ['delivery', 'create', 'Order refunds', '--projects', 'backend,frontend'],
      backend,
    );
    expect(deliveryOutput.join('\n')).toContain('order-refunds');
    expect(deliveryOutput.join('\n')).toContain('umbraloom delivery use order-refunds');
    await run(['delivery', 'use', 'order-refunds'], backend);

    const changeFile = join(temp.path, 'change.yaml');
    await writeFile(
      changeFile,
      [
        'title: Add refund specs',
        'description: Initial refund specification set.',
        'targets:',
        '  - action: add',
        '    specId: req-refunds',
        '    title: Refund requirements',
        '    kind: requirement',
        '    scope:',
        '      type: delivery',
        '      deliveryId: order-refunds',
        '    content: Customers can request a refund.',
        '  - action: add',
        '    specId: backend-contract',
        '    title: Backend refund contract',
        '    kind: requirement',
        '    scope:',
        '      type: project',
        '      projectId: backend',
        '    content: Backend contract.',
        '  - action: add',
        '    specId: frontend-flow',
        '    title: Frontend refund flow',
        '    kind: requirement',
        '    scope:',
        '      type: project',
        '      projectId: frontend',
        '    content: Frontend flow.',
        '',
      ].join('\n'),
    );

    const createOutput = await run(['change', 'create', '--file', changeFile], backend);
    expect(createOutput.join('\n')).toContain('add-refund-specs');
    expect(createOutput.join('\n')).toContain('proposed');

    await run(['change', 'apply', 'add-refund-specs'], backend);
    const verifyOutput = await run(['change', 'verify', 'add-refund-specs'], backend);
    expect(verifyOutput.join('\n')).toContain('merged');

    const evidenceOutput = await run(
      [
        'change',
        'evidence',
        'add-refund-specs',
        '-s',
        'Refund tests passed',
        '--command',
        'pnpm test',
        '-u',
        'https://ci.example.test/runs/1',
      ],
      backend,
    );
    expect(evidenceOutput.join('\n')).toContain('Recorded evidence');

    const listOutput = await run(['delivery', 'list'], backend);
    expect(listOutput.join('\n')).toContain('* order-refunds');

    const specListOutput = await run(['spec', 'list'], backend);
    const listedSpecs = specListOutput.join('\n');
    expect(listedSpecs).toContain('req-refunds');
    expect(listedSpecs).toContain('backend-contract');
    expect(listedSpecs).toContain('frontend-flow');

    const specShowOutput = await run(['spec', 'show', 'req-refunds'], backend);
    expect(specShowOutput.join('\n')).toContain('Customers can request a refund.');
    expect(specShowOutput.join('\n')).toContain('Source change: add-refund-specs');

    const changeShowOutput = await run(['change', 'show', 'add-refund-specs'], backend);
    const shownChange = changeShowOutput.join('\n');
    expect(shownChange).toContain('Status: merged');
    expect(shownChange).toContain('Events:');
    expect(shownChange).toContain('change.merged');
    expect(shownChange).toContain('Evidence:');
    expect(shownChange).toContain('[test] Refund tests passed');
    expect(shownChange).toContain('command pnpm test');
    expect(shownChange).toContain('Trace:');
    expect(shownChange).toContain('changes -> spec:req-refunds');

    const backendStatus = await run(['status'], backend);
    const backendStatusOutput = backendStatus.join('\n');
    expect(backendStatusOutput).toContain('Selected delivery: order-refunds');
    expect(backendStatusOutput).toContain('Specs: 3');
    expect(backendStatusOutput).toContain('merged 1');

    const frontendStatus = await run(['status'], frontend);
    expect(frontendStatus.join('\n')).toContain('Selected delivery: none');

    await run(['delivery', 'use', 'order-refunds'], frontend);
    const frontendSelections = await run(['status'], frontend);
    expect(frontendSelections.join('\n')).toContain('Selected delivery: order-refunds');
  });

  it('revises a change plan and reports non-blocking warnings', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    await mkdir(backend);

    const run = createRunner(home);
    await run(['init', '--mode', 'personal', '--name', 'Personal'], temp.path);
    await setupProject(run, backend);
    await run(['delivery', 'create', 'Order refunds', '--id', 'order-refunds'], backend);
    await run(['delivery', 'use', 'order-refunds'], backend);

    const changeFile = join(temp.path, 'change.yaml');
    await writeFile(
      changeFile,
      [
        'title: Add refund requirement',
        'targets:',
        '  - action: add',
        '    specId: req-refunds',
        '    title: Refund requirements',
        '    kind: requirement',
        '    scope:',
        '      type: delivery',
        '      deliveryId: order-refunds',
        '    content: Customers can request a refund.',
        '',
      ].join('\n'),
    );
    await run(['change', 'create', '--file', changeFile, '--id', 'refund-change'], backend);

    const revisionFile = join(temp.path, 'revision.yaml');
    await writeFile(
      revisionFile,
      [
        'tasks:',
        '  - id: task-1',
        '    title: Implement refund API',
        '    status: todo',
        '    specIds:',
        '      - req-refunds',
        '    evidence: []',
        '',
      ].join('\n'),
    );
    const revisionOutput = await run(
      ['change', 'revise', 'refund-change', '--file', revisionFile],
      backend,
    );
    expect(revisionOutput.join('\n')).toContain('Revised change "refund-change"');
    expect(revisionOutput.join('\n')).toContain('Plan warnings (non-blocking)');

    const showOutput = (await run(['change', 'show', 'refund-change'], backend)).join('\n');
    expect(showOutput).toContain('task-1 [todo] Implement refund API');
    expect(showOutput).toContain('specs req-refunds');
    expect(showOutput).toContain('1 task(s) are not done.');

    await run(['change', 'apply', 'refund-change'], backend);
    const verifyOutput = (await run(['change', 'verify', 'refund-change'], backend)).join('\n');
    expect(verifyOutput).toContain('Verified and merged change "refund-change" (merged)');
    expect(verifyOutput).toContain('1 task(s) are not done.');
  });

  it('keeps per-project selections, requires explicit binding, and clears archived ones', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    const frontend = join(temp.path, 'frontend');
    await mkdir(backend);
    await mkdir(frontend);

    const run = createRunner(home);
    await run(['init', '--mode', 'personal', '--name', 'Personal'], temp.path);
    await setupProject(run, backend);
    await setupProject(run, frontend);

    await run(['delivery', 'create', 'Shared work', '--projects', 'backend,frontend'], backend);
    await run(['delivery', 'create', 'Backend only'], backend);
    await run(['delivery', 'use', 'backend-only'], backend);

    const backendList = (await run(['delivery', 'list'], backend)).join('\n');
    expect(backendList).toContain('* backend-only');
    expect(backendList).not.toContain('* shared-work');
    expect(backendList).toContain('shared-work');

    const frontendList = (await run(['delivery', 'list'], frontend)).join('\n');
    expect(frontendList).toContain('shared-work');
    expect(frontendList).not.toContain('backend-only');
    expect(frontendList).not.toContain('* shared-work');

    const frontendStatus = (await run(['status'], frontend)).join('\n');
    expect(frontendStatus).toContain('Selected delivery: none');

    await run(['delivery', 'use', 'shared-work'], frontend);
    const frontendSelected = (await run(['status'], frontend)).join('\n');
    expect(frontendSelected).toContain('Selected delivery: shared-work');

    const backendStillSelected = (await run(['status'], backend)).join('\n');
    expect(backendStillSelected).toContain('Selected delivery: backend-only');

    await markWorkflowComplete(home, 'backend-only');
    await run(
      ['delivery', 'archive', 'backend-only', '-n', 'Completed backend-only delivery'],
      backend,
    );
    const archivedShow = (await run(['delivery', 'show', 'backend-only'], backend)).join('\n');
    expect(archivedShow).toContain('Archive note: Completed backend-only delivery');
    const backendAfterArchive = (await run(['status'], backend)).join('\n');
    expect(backendAfterArchive).toContain('Selected delivery: none');
    expect(backendAfterArchive).toContain('Active deliveries: 1');

    const activeList = (await run(['delivery', 'list'], backend)).join('\n');
    expect(activeList).not.toContain('backend-only');
    expect(activeList).toContain('shared-work');

    const allList = (await run(['delivery', 'list', '--all'], backend)).join('\n');
    expect(allList).toContain('backend-only');
    expect(allList).toContain('[archived]');
  });
});
