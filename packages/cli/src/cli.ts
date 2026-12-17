/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { Command } from 'commander';
import { createUmbraloomRuntime, type Clock, type IdGenerator } from '@umbraloom/engine';
import { HostIntegrationService } from '@umbraloom/hosts';
import { createDefaultCommands, type CliCommand, type CommandContext } from './commands';

export interface CliDependencies {
  version: string;
  clock: Clock;
  ids: IdGenerator;
  home: string;
  cwd?: string | undefined;
  commands?: readonly CliCommand[] | undefined;
}

export function createCli(dependencies: CliDependencies): Command {
  const program = new Command();

  program
    .name('umbraloom')
    .description('A requirement delivery tool for AI agents: Core as the basis, Spec as the axis.')
    .version(dependencies.version);

  const runtime = createUmbraloomRuntime({
    home: dependencies.home,
    clock: dependencies.clock,
    ids: dependencies.ids,
  });

  const context: CommandContext = {
    version: dependencies.version,
    clock: dependencies.clock,
    ids: dependencies.ids,
    cwd: dependencies.cwd ?? process.cwd(),
    runtime,
    hosts: new HostIntegrationService({ moduleStore: runtime.moduleStore }),
  };

  for (const command of dependencies.commands ?? createDefaultCommands()) {
    command.attach(program, context);
  }

  return program;
}
