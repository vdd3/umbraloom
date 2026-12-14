/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { Command } from 'commander';
import type { Clock, IdGenerator } from '@umbraloom/engine';
import { createDefaultCommands, type CliCommand, type CommandContext } from './commands';

export interface CliDependencies {
  version: string;
  clock: Clock;
  ids: IdGenerator;
  commands?: readonly CliCommand[];
}

export function createCli(dependencies: CliDependencies): Command {
  const program = new Command();

  program
    .name('umbraloom')
    .description('Spec-driven, memory-backed delivery workflow for coding agents.')
    .version(dependencies.version);

  const context: CommandContext = {
    clock: dependencies.clock,
    ids: dependencies.ids,
  };

  for (const command of dependencies.commands ?? createDefaultCommands()) {
    command.attach(program, context);
  }

  return program;
}
