/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { EngineError } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';

export class DoctorCommand implements CliCommand {
  readonly name = 'doctor';
  readonly description = 'Check the local index, Cores, and project pointer.';

  attach(program: Command, context: CommandContext): void {
    program
      .command(this.name)
      .description(this.description)
      .action(async () => {
        let failed = false;

        try {
          const entries = await context.runtime.coreRegistry.listCores();
          if (entries.length === 0) {
            console.log(
              '[fail] No Cores are registered. Run `umbraloom init` or `umbraloom core join <location>`.',
            );
            failed = true;
          } else {
            for (const entry of entries) {
              if (entry.manifest) {
                console.log(
                  `[ok] Core "${entry.manifest.name}" (${entry.registration.id}) at ${entry.registration.location}`,
                );
              } else {
                console.log(
                  `[fail] Core "${entry.registration.id}" at ${entry.registration.location}: ${entry.error ?? 'unavailable'}`,
                );
                failed = true;
              }
            }

            const defaultEntry = entries.find((entry) => entry.isDefault);
            if (!defaultEntry) {
              console.log('[fail] No default Core is set.');
              failed = true;
            } else if (!defaultEntry.manifest) {
              console.log(`[fail] Default Core "${defaultEntry.registration.id}" is unavailable.`);
              failed = true;
            } else {
              console.log(`[ok] Default Core: ${defaultEntry.registration.id}`);
            }
          }
        } catch (error) {
          if (error instanceof EngineError) {
            console.log(`[fail] ${error.message}`);
            failed = true;
          } else {
            throw error;
          }
        }

        try {
          const pointer = await context.runtime.projectRegistry.getProjectPointer(context.cwd);
          if (!pointer) {
            console.log('[ok] No project pointer in the current directory.');
          } else {
            try {
              const resolved = await context.runtime.projectRegistry.resolveProject(context.cwd);
              console.log(
                `[ok] Project "${resolved.project.name}" (${resolved.project.id}) in Core "${resolved.core.manifest.name}" (${resolved.core.manifest.id}).`,
              );
            } catch (error) {
              if (error instanceof EngineError) {
                console.log(`[fail] Project pointer: ${error.message}`);
                failed = true;
              } else {
                throw error;
              }
            }
          }
        } catch (error) {
          if (error instanceof EngineError) {
            console.log(`[fail] Project pointer: ${error.message}`);
            failed = true;
          } else {
            throw error;
          }
        }

        if (failed) {
          throw new EngineError('DOCTOR_FAILED', 'Doctor found problems.');
        }

        console.log('All checks passed.');
      });
  }
}
