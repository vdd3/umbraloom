/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { homedir } from 'node:os';
import { join } from 'node:path';
import { Command } from 'commander';
import { createUmbraloomRuntime, type Clock, type IdGenerator } from '@umbraloom/engine';
import { HostIntegrationService } from '@umbraloom/hosts';
import { readGitBranch } from './branch';
import { createDefaultCommands, type CliCommand, type CommandContext } from './commands';

export interface CliDependencies {
  version: string;
  clock: Clock;
  ids: IdGenerator;
  home: string;
  userHome?: string | undefined;
  cwd?: string | undefined;
  resolveBranch?: ((projectPath: string) => Promise<string | null>) | undefined;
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
    resolveBranch: dependencies.resolveBranch ?? readGitBranch,
    hosts: new HostIntegrationService({
      userHome: dependencies.userHome ?? homedir(),
      stateRoot: join(runtime.home, 'hosts'),
    }),
  };

  for (const command of dependencies.commands ?? createDefaultCommands()) {
    command.attach(program, context);
  }

  return program;
}
