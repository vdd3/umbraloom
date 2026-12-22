/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { basename, resolve } from 'node:path';
import type { Command } from 'commander';
import { EngineError, ensureValidId, slugify, type CoreType } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import {
  ensureGlobalHostInstalled,
  installProjectHost,
  resolveProjectHostPath,
} from './project-host';

interface InitOptions {
  mode?: string;
  personal?: boolean;
  team?: boolean;
  name?: string;
  id?: string;
  location?: string;
  host?: string;
}

export class InitCommand implements CliCommand {
  readonly name = 'init';
  readonly description = 'Initialize a Core.';

  attach(program: Command, context: CommandContext): void {
    program
      .command(this.name)
      .description(this.description)
      .option('-m, --mode <mode>', 'Core mode: personal or team (default: personal)')
      .option('-p, --personal', 'Initialize a personal Core')
      .option('-t, --team', 'Initialize a team Core')
      .option('-n, --name <name>', 'Core name')
      .option('-i, --id <id>', 'Core ID')
      .option('-l, --location <path>', 'Core directory')
      .option(
        '--host <hostId>',
        'Also install project-level host content for a globally installed host',
      )
      .action(async (options: InitOptions) => {
        const mode = resolveMode(options);
        if (mode === 'team' && !options.location) {
          throw new EngineError(
            'INVALID_INPUT',
            'Team cores require --location.',
            'Provide a shared directory path with -l/--location <path>.',
          );
        }

        const explicitLocation = options.location
          ? resolve(context.cwd, options.location)
          : undefined;
        const name =
          options.name?.trim() ||
          (mode === 'personal'
            ? 'Personal'
            : (explicitLocation ? basename(explicitLocation) : '') || 'Team');
        const id = options.id ? ensureValidId(options.id, 'Core ID') : slugify(name, mode);
        const location = explicitLocation ?? resolve(context.runtime.home, 'cores', id);

        if (options.host !== undefined) {
          await ensureGlobalHostInstalled(context, options.host);
        }

        const handle = await context.runtime.coreRegistry.initCore({
          name,
          type: mode,
          id,
          location,
        });

        console.log(
          `Created ${handle.manifest.type} Core "${handle.manifest.name}" (${handle.manifest.id}) at ${handle.registration.location}.`,
        );

        if (options.host !== undefined) {
          const adapter = context.hosts.getHost(options.host);
          const projectPath = await resolveProjectHostPath(context);
          const state = await installProjectHost(context, options.host, projectPath);
          console.log(
            `Installed ${adapter.name} project integration at ${projectPath} (${state.directories.length} managed directories).`,
          );
        }
      });
  }
}

function resolveMode(options: InitOptions): CoreType {
  if (options.personal && options.team) {
    throw new EngineError('INVALID_INPUT', 'Choose either --personal/-p or --team/-t, not both.');
  }
  const selected = options.personal ? 'personal' : options.team ? 'team' : undefined;
  if (options.mode && selected && options.mode !== selected) {
    throw new EngineError(
      'INVALID_INPUT',
      `Core mode "${options.mode}" conflicts with the selected ${selected} mode.`,
    );
  }
  return parseMode(selected ?? options.mode ?? 'personal');
}

function parseMode(value: string): CoreType {
  if (value === 'personal' || value === 'team') {
    return value;
  }

  throw new EngineError(
    'INVALID_INPUT',
    `Unknown Core mode "${value}".`,
    'Use "personal" or "team".',
  );
}
