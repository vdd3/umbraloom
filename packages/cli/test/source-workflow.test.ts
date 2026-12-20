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

describe('CLI source and project workflow', () => {
  it('registers sources, captures snapshots, imports local files, and adds projects', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const backend = join(temp.path, 'backend');
    const frontend = join(temp.path, 'frontend');
    const docs = join(temp.path, 'docs');
    await mkdir(backend);
    await mkdir(frontend);
    await mkdir(docs);

    const run = createRunner(home);
    await run(['init', '--mode', 'personal', '--name', 'Personal'], temp.path);
    await run(['project', 'add'], backend);
    await run(['project', 'add'], frontend);
    await run(['delivery', 'create', 'Order refunds', '--id', 'order-refunds'], backend);
    await run(['delivery', 'use', 'order-refunds'], backend);

    let lines = await run(
      [
        'source',
        'add',
        'Refund brief',
        '--id',
        'refund-brief',
        '--locator',
        'https://yuque.example/docs/refund-brief',
        '--kind',
        'document',
        '--provider',
        'yuque',
        '--access-hint',
        'Read with the Yuque MCP server.',
      ],
      backend,
    );
    expect(lines.join('\n')).toContain('refund-brief');

    const contentFile = join(temp.path, 'refund-brief.md');
    await writeFile(contentFile, '# Refund brief\nCustomers can request a refund within 30 days.');
    lines = await run(['source', 'capture', 'refund-brief', '--file', contentFile], backend);
    expect(lines.join('\n')).toContain('snapshot v1');

    lines = await run(['source', 'show', 'refund-brief', '--content'], backend);
    expect(lines.join('\n')).toContain('Customers can request a refund within 30 days.');
    expect(lines.join('\n')).toContain('Read with the Yuque MCP server.');

    await writeFile(join(docs, 'one.md'), '# One\nFirst document.');
    await writeFile(join(docs, 'two.txt'), 'Second document.');
    lines = await run(['source', 'import', docs, '--kind', 'document'], backend);
    expect(lines.join('\n')).toContain('Imported 2 file(s): 2 created');
    lines = await run(['source', 'import', docs, '--kind', 'document'], backend);
    expect(lines.join('\n')).toContain('2 unchanged');
    lines = await run(['source', 'list'], backend);
    expect(lines.join('\n')).toContain('one.md');
    expect(lines.join('\n')).toContain('two.txt');

    lines = await run(['delivery', 'add-project', 'order-refunds', 'frontend'], backend);
    expect(lines.join('\n')).toContain('Added project "frontend"');
    expect(lines.join('\n')).toContain('Created 5 onboarding task(s)');
    lines = await run(['task', 'list'], backend);
    expect(lines.join('\n')).toContain('[project-onboarding]');
    expect(lines.join('\n')).toContain('frontend');
    const listedTask = lines.find((line) => line.includes('provide-requirement'));
    expect(listedTask).toBeDefined();
    const taskId = listedTask!.split(/\s+/)[0]!;

    lines = await run(['task', 'show', taskId], backend);
    expect(lines.join('\n')).toContain('Spec kinds: requirement (all)');
    lines = await run(['task', 'complete', taskId], backend);
    expect(lines.join('\n')).toContain('Completed task');

    await expect(run(['delivery', 'archive', 'order-refunds'], backend)).rejects.toMatchObject({
      code: 'DELIVERY_INCOMPLETE',
    });
  });
});
