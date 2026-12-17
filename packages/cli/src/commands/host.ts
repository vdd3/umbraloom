/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { HOST_SKILLS, type HostAdapter, type HostState } from '@umbraloom/hosts';
import type { CliCommand, CommandContext } from './command';
import { resolveAttachedProject } from './scope';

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
        const project = await context.runtime.projectRegistry.getProjectPointer(context.cwd);
        const installed = new Set<string>();
        if (project) {
          const states = await context.hosts.listInstalled(project.projectPath);
          for (const state of states) {
            installed.add(state.host);
          }
        }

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
      .description(
        'Install or refresh host-native commands, capability skills, and semantic skills in this project.',
      )
      .action(async (hostId: string) => {
        const project = await resolveAttachedProject(context);
        const adapter = context.hosts.getHost(hostId);
        const core = await context.runtime.coreRegistry.resolveCoreById(project.pointer.coreId);
        const selected = await context.runtime.deliverySelection.current(
          core,
          project.pointer.projectId,
        );
        const state = await context.hosts.install({
          host: hostId,
          projectPath: project.projectPath,
          moduleVersions: selected?.moduleVersions,
        });

        const semanticSkills = state.directories.filter((entry) => entry.kind === 'semantic-skill');
        const capabilitySkills = state.directories.filter(
          (entry) => entry.kind === 'builtin-skill',
        );
        console.log(`Installed ${adapter.name} integration for this project.`);
        console.log(
          capabilitySkills.length > 0
            ? `Capability skills: ${capabilitySkills.map((entry) => entry.path.split('/').at(-1)).join(', ')}`
            : 'Capability skills: none',
        );
        console.log(
          semanticSkills.length > 0
            ? `Semantic skills: ${semanticSkills.map((entry) => `${entry.moduleId}@${entry.moduleVersion}`).join(', ')}`
            : 'Semantic skills: none',
        );
      });

    host
      .command('status [hostId]')
      .description('Show host integration state for this project.')
      .action(async (hostId?: string) => {
        const project = await resolveAttachedProject(context);

        if (hostId !== undefined) {
          const adapter = context.hosts.getHost(hostId);
          const state = await context.hosts.status(hostId, project.projectPath);
          if (!state) {
            console.log(`${adapter.name} integration is not installed in this project.`);
            return;
          }
          printHostState(state, adapter);
          return;
        }

        const states = await context.hosts.listInstalled(project.projectPath);
        if (states.length === 0) {
          console.log('No host integrations are installed in this project.');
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
      .description('Remove a host integration from this project.')
      .action(async (hostId: string) => {
        const project = await resolveAttachedProject(context);
        const adapter = context.hosts.getHost(hostId);
        await context.hosts.remove(hostId, project.projectPath);
        console.log(`Removed ${adapter.name} integration from this project.`);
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

  console.log('Semantic skills:');
  const skills = state.directories.filter((entry) => entry.kind === 'semantic-skill');
  if (skills.length === 0) {
    console.log('  (none)');
  } else {
    for (const entry of skills) {
      console.log(`  ${entry.moduleId}@${entry.moduleVersion} -> ${entry.path}`);
    }
  }
}
