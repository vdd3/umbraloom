/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FakeClock, SequentialIdGenerator } from '@umbraloom/test-kit';
import { createCli } from '../src/cli';
import type { CliCommand } from '../src/commands';

function createTestCli(commands?: readonly CliCommand[]) {
  return createCli({
    version: '0.0.0-test',
    clock: new FakeClock(),
    ids: new SequentialIdGenerator(),
    home: join(tmpdir(), 'umbraloom-cli-test-home'),
    cwd: join(tmpdir(), 'umbraloom-cli-test-project'),
    commands,
  });
}

describe('createCli', () => {
  it('exposes the core command surface', () => {
    const help = createTestCli().helpInformation();

    expect(help).toContain('init');
    expect(help).toContain('core');
    expect(help).toContain('project');
    expect(help).toContain('module');
    expect(help).toContain('business');
    expect(help).toContain('host');
    expect(help).toContain('delivery');
    expect(help).toContain('change');
    expect(help).toContain('spec');
    expect(help).toContain('status');
    expect(help).toContain('doctor');
  });

  it('injects shared dependencies into commands', async () => {
    let observed: Date | undefined;
    let observedCwd: string | undefined;

    const inspect: CliCommand = {
      name: 'inspect',
      description: 'Inspect the command context.',
      attach(program, context) {
        program.command('inspect').action(() => {
          observed = context.clock.now();
          observedCwd = context.cwd;
        });
      },
    };

    const now = new Date('2026-02-03T04:05:06.000Z');
    const program = createCli({
      version: '0.0.0-test',
      clock: new FakeClock(now),
      ids: new SequentialIdGenerator(),
      home: join(tmpdir(), 'umbraloom-cli-test-home'),
      cwd: join(tmpdir(), 'umbraloom-cli-test-project'),
      commands: [inspect],
    });

    await program.parseAsync(['node', 'umbraloom', 'inspect']);
    expect(observed?.toISOString()).toBe(now.toISOString());
    expect(observedCwd).toBe(join(tmpdir(), 'umbraloom-cli-test-project'));
  });
});
