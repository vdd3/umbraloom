/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { FakeClock, SequentialIdGenerator } from '@umbraloom/test-kit';
import { createCli } from '../src/cli';
import type { CliCommand } from '../src/commands';
import { NotImplementedError } from '../src/errors';

function createTestCli(commands?: readonly CliCommand[]) {
  return createCli({
    version: '0.0.0-test',
    clock: new FakeClock(),
    ids: new SequentialIdGenerator(),
    ...(commands ? { commands } : {}),
  });
}

describe('createCli', () => {
  it('exposes the planned command surface', () => {
    const help = createTestCli().helpInformation();

    expect(help).toContain('init');
    expect(help).toContain('core');
    expect(help).toContain('project');
    expect(help).toContain('doctor');
  });

  it('reports commands that are not implemented yet', async () => {
    const program = createTestCli();

    await expect(program.parseAsync(['node', 'umbraloom', 'init'])).rejects.toBeInstanceOf(
      NotImplementedError,
    );
  });

  it('injects shared dependencies into commands', async () => {
    let observed: Date | undefined;

    const inspect: CliCommand = {
      name: 'inspect',
      description: 'Inspect the command context.',
      attach(program, context) {
        program.command('inspect').action(() => {
          observed = context.clock.now();
        });
      },
    };

    const now = new Date('2026-02-03T04:05:06.000Z');
    const program = createCli({
      version: '0.0.0-test',
      clock: new FakeClock(now),
      ids: new SequentialIdGenerator(),
      commands: [inspect],
    });

    await program.parseAsync(['node', 'umbraloom', 'inspect']);
    expect(observed?.toISOString()).toBe(now.toISOString());
  });
});
