/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolve } from 'node:path';
import type { Command } from 'commander';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope } from './scope';

export class CoreCommand implements CliCommand {
  readonly name = 'core';
  readonly description = 'Manage Cores.';

  attach(program: Command, context: CommandContext): void {
    const core = program.command(this.name).description(this.description);

    core
      .command('join <location>')
      .description('Register an existing Core from a shared location.')
      .action(async (location: string) => {
        const handle = await context.runtime.coreRegistry.joinCore(resolve(context.cwd, location));
        console.log(
          `Joined Core "${handle.manifest.name}" (${handle.manifest.id}) at ${handle.registration.location}.`,
        );
      });

    core
      .command('path')
      .description("Print the local path of the current project's Core.")
      .action(async () => {
        const scope = await resolveCwdScope(context);
        console.log(scope.core.registration.location);
      });

    core
      .command('use <core>')
      .description('Set the default Core by ID or name.')
      .action(async (ref: string) => {
        const handle = await context.runtime.coreRegistry.useCore(ref);
        console.log(`Default Core is now "${handle.manifest.name}" (${handle.manifest.id}).`);
      });

    core
      .command('list')
      .description('List registered Cores.')
      .action(async () => {
        const entries = await context.runtime.coreRegistry.listCores();
        if (entries.length === 0) {
          console.log('No Cores are registered.');
          return;
        }

        for (const entry of entries) {
          const marker = entry.isDefault ? '*' : ' ';
          const name = entry.manifest?.name ?? '(unavailable)';
          const type = entry.manifest?.type ?? '-';
          const error = entry.error ? `  [${entry.error}]` : '';
          console.log(
            `${marker} ${entry.registration.id}  ${name}  ${type}  ${entry.registration.location}${error}`,
          );
        }
      });
  }
}
