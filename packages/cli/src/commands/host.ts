/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { HOST_SKILLS, type HostAdapter, type HostState } from '@umbraloom/hosts';
import type { CliCommand, CommandContext } from './command';

export class HostCommand implements CliCommand {
  readonly name = 'host';
  readonly description = 'Manage host integrations.';

  attach(program: Command, context: CommandContext): void {
    const host = program.command(this.name).description(this.description);

    host
      .command('list')
      .description('List available host adapters.')
      .action(async () => {
        const adapters = context.hosts.listHosts();
        const installed = new Set((await context.hosts.listInstalled()).map((state) => state.host));

        if (adapters.length === 0) {
          console.log('No host adapters are available.');
          return;
        }

        for (const adapter of adapters) {
          const marker = installed.has(adapter.id) ? '*' : ' ';
          console.log(`${marker} ${adapter.id}  ${adapter.name}  ${adapter.description}`);
        }
      });

    host
      .command('skills')
      .description('List built-in capability skills available for host injection.')
      .action(async () => {
        for (const skill of HOST_SKILLS) {
          console.log(`${skill.name}  ${skill.description}`);
        }
      });

    host
      .command('install <hostId>')
      .description('Install or refresh workflow commands or skills and capability skills globally.')
      .action(async (hostId: string) => {
        const adapter = context.hosts.getHost(hostId);
        const state = await context.hosts.install({ host: hostId });
        const capabilitySkills = state.directories.filter(
          (entry) => entry.kind === 'builtin-skill',
        );
        console.log(`Installed ${adapter.name} integration globally.`);
        console.log(
          capabilitySkills.length > 0
            ? `Capability skills: ${capabilitySkills.map((entry) => entry.path.split('/').at(-1)).join(', ')}`
            : 'Capability skills: none',
        );
      });

    host
      .command('status [hostId]')
      .description('Show global host integration state.')
      .action(async (hostId?: string) => {
        if (hostId !== undefined) {
          const adapter = context.hosts.getHost(hostId);
          const state = await context.hosts.status(hostId);
          if (!state) {
            console.log(`${adapter.name} integration is not installed.`);
            return;
          }
          printHostState(state, adapter);
          return;
        }

        const states = await context.hosts.listInstalled();
        if (states.length === 0) {
          console.log('No host integrations are installed.');
          return;
        }

        states.forEach((state, index) => {
          if (index > 0) {
            console.log('');
          }
          printHostState(state, context.hosts.getHost(state.host));
        });
      });

    host
      .command('remove <hostId>')
      .description('Remove a global host integration.')
      .action(async (hostId: string) => {
        const adapter = context.hosts.getHost(hostId);
        await context.hosts.remove(hostId);
        console.log(`Removed ${adapter.name} integration.`);
      });
  }
}

function printHostState(state: HostState, adapter: HostAdapter): void {
  console.log(`Host: ${adapter.id} (${adapter.name})`);
  console.log('Command surfaces:');
  const commands = state.directories.filter((entry) => entry.kind === 'commands');
  if (commands.length === 0) {
    console.log('  (none)');
  } else {
    for (const entry of commands) {
      console.log(`  ${entry.path}`);
    }
  }

  console.log('Capability skills:');
  const builtins = state.directories.filter((entry) => entry.kind === 'builtin-skill');
  if (builtins.length === 0) {
    console.log('  (none)');
  } else {
    for (const entry of builtins) {
      console.log(`  ${entry.path}`);
    }
  }
}
