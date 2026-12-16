/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir } from 'node:fs/promises';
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

describe('CLI knowledge and recall workflow', () => {
  it('adds, confirms, shows, and recalls knowledge', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const project = join(temp.path, 'backend');
    await mkdir(project);

    const run = createRunner(home);
    await run(['init', '-p'], temp.path);
    await run(['project', 'add'], project);

    const addOutput = (
      await run(
        [
          'knowledge',
          'add',
          'Refund decision',
          '--core',
          '--kind',
          'decision',
          '--content',
          'Refunds are allowed within 30 days.',
        ],
        project,
      )
    ).join('\n');
    expect(addOutput).toContain('Added knowledge');
    const knowledgeId = addOutput.match(/kn-[a-z0-9-]+/)?.[0];
    expect(knowledgeId).toBeDefined();

    const listOutput = (await run(['knowledge', 'list'], project)).join('\n');
    expect(listOutput).toContain('Refund decision');
    expect(listOutput).toContain('[candidate]');

    const showOutput = (await run(['knowledge', 'show', knowledgeId!], project)).join('\n');
    expect(showOutput).toContain('Refunds are allowed within 30 days.');

    const confirmOutput = (await run(['knowledge', 'confirm', knowledgeId!], project)).join('\n');
    expect(confirmOutput).toContain('Confirmed knowledge');

    const recallOutput = (await run(['recall', 'refund'], project)).join('\n');
    expect(recallOutput).toContain('[knowledge]');
    expect(recallOutput).toContain('Refund decision');
  });
});
