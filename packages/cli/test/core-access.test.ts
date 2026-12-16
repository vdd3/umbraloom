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

describe('CLI local Core access', () => {
  it('prints the local Core path for the current project', async () => {
    const temp = await createTemp();
    const home = join(temp.path, 'home');
    const project = join(temp.path, 'backend');
    await mkdir(project);

    const run = createRunner(home);
    await run(['init', '-p'], temp.path);
    await run(['project', 'add'], project);

    const lines = await run(['core', 'path'], project);
    expect(lines.join('\n').trim()).toBe(join(home, 'cores', 'personal'));
  });
});
