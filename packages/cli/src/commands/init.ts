/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { basename, resolve } from 'node:path';
import type { Command } from 'commander';
import { EngineError, ensureValidId, slugify, type CoreType } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';

interface InitOptions {
  mode: string;
  name?: string;
  id?: string;
  location?: string;
}

export class InitCommand implements CliCommand {
  readonly name = 'init';
  readonly description = 'Initialize a Core.';

  attach(program: Command, context: CommandContext): void {
    program
      .command(this.name)
      .description(this.description)
      .option('--mode <mode>', 'Core mode: personal or team', 'personal')
      .option('--name <name>', 'Core name')
      .option('--id <id>', 'Core ID')
      .option('--location <path>', 'Core directory')
      .action(async (options: InitOptions) => {
        const mode = parseMode(options.mode);
        if (mode === 'team' && !options.location) {
          throw new EngineError(
            'INVALID_INPUT',
            'Team cores require --location.',
            'Provide a shared directory path with --location <path>.',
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

        const handle = await context.runtime.coreRegistry.initCore({
          name,
          type: mode,
          id,
          location,
        });

        console.log(
          `Created ${handle.manifest.type} Core "${handle.manifest.name}" (${handle.manifest.id}) at ${handle.registration.location}.`,
        );
      });
  }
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
