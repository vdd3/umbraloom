/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolve } from 'node:path';
import type { Command } from 'commander';
import {
  EngineError,
  detectCoreSyncTransportKind,
  type CoreSyncMode,
  type CoreSyncTransportKind,
} from '@umbraloom/engine';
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
      .command('clone <remote>')
      .description('Create a local replica of a remote Core.')
      .option('-t, --transport <transport>', 'Transport to use: folder or git.')
      .option('-p, --path <path>', 'Local replica directory.')
      .action(async (remote: string, options: { transport?: string; path?: string }) => {
        const transport = parseTransportOption(options.transport, remote);
        const location = isRemoteLocation(remote) ? remote : resolve(context.cwd, remote);
        const result = await context.runtime.coreSync.clone({
          remote: location,
          transport,
          ...(options.path === undefined ? {} : { localPath: resolve(context.cwd, options.path) }),
        });
        console.log(
          `Cloned Core "${result.core.manifest.name}" (${result.core.manifest.id}) to ${result.core.registration.location}.`,
        );
        console.log(`Origin: ${result.state.origin.transport} ${result.state.origin.location}`);
      });

    core
      .command('sync')
      .description('Synchronize the current local Core with its remote origin.')
      .option('-s, --status', 'Show the sync origin and any pending conflict workspace.')
      .option('-c, --continue', 'Apply resolved sync conflict files.')
      .option('-a, --abort', 'Discard the pending sync conflict workspace.')
      .option('--pull', 'Refresh from the remote Core without pushing local changes.')
      .option('--push', 'Push local changes without refreshing from the remote Core.')
      .action(
        async (options: {
          status?: boolean;
          continue?: boolean;
          abort?: boolean;
          pull?: boolean;
          push?: boolean;
        }) => {
          const specialActions = [
            options.status === true,
            options.continue === true,
            options.abort === true,
          ].filter(Boolean).length;
          if (specialActions > 1) {
            throw new EngineError(
              'INVALID_INPUT',
              'Use at most one of --status, --continue, and --abort.',
            );
          }
          if (specialActions > 0 && (options.pull === true || options.push === true)) {
            throw new EngineError(
              'INVALID_INPUT',
              '--pull and --push cannot be combined with --status, --continue, or --abort.',
            );
          }
          if (options.pull === true && options.push === true) {
            throw new EngineError('INVALID_INPUT', 'Use at most one of --pull and --push.');
          }

          const scope = await resolveCwdScope(context);
          const coreId = scope.core.manifest.id;
          const sync = context.runtime.coreSync;

          if (options.status === true) {
            const status = await sync.status(coreId);
            if (!status) {
              console.log(`Core "${coreId}" is not linked to a remote Core.`);
              return;
            }
            console.log(`Core: ${status.coreId}`);
            console.log(`Origin: ${status.origin.transport} ${status.origin.location}`);
            console.log(`Last synced: ${status.lastSyncedAt}`);
            if (!status.pendingConflict) {
              console.log('Pending conflict: none');
              return;
            }
            console.log(
              `Pending conflict (${status.pendingConflict.mode}): ${status.pendingConflict.workspace}`,
            );
            for (const path of status.pendingConflict.conflictPaths) {
              console.log(`  ${path}`);
            }
            return;
          }

          if (options.continue === true) {
            const result = await sync.continueSync(coreId);
            printSyncResult(result);
            return;
          }

          if (options.abort === true) {
            const aborted = await sync.abortSync(coreId);
            console.log(
              aborted
                ? `Aborted pending sync conflicts for Core "${coreId}".`
                : `Core "${coreId}" has no pending sync conflicts.`,
            );
            return;
          }

          const mode: CoreSyncMode =
            options.pull === true ? 'pull' : options.push === true ? 'push' : 'both';
          const result = await sync.sync(coreId, mode);
          if (result.status === 'conflicts') {
            console.log(`Sync conflicts for Core "${result.coreId}":`);
            for (const path of result.conflictPaths) {
              console.log(`  ${path}`);
            }
            console.log(`Workspace: ${result.workspace}`);
            console.log(
              'Resolve the conflict files, then run `umbraloom core sync --continue`, or discard them with `umbraloom core sync --abort`.',
            );
            return;
          }
          printSyncResult(result);
        },
      );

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

function printSyncResult(result: {
  readonly mode: CoreSyncMode;
  readonly pushed: number;
  readonly pulled: number;
}): void {
  console.log(`Synced Core (${result.mode}; pushed ${result.pushed}, pulled ${result.pulled}).`);
}

function parseTransportOption(value: string | undefined, remote: string): CoreSyncTransportKind {
  if (value === undefined) {
    return detectCoreSyncTransportKind(remote);
  }
  if (value !== 'folder' && value !== 'git') {
    throw new EngineError(
      'INVALID_INPUT',
      `Unknown sync transport "${value}".`,
      'Use folder or git.',
    );
  }
  return value;
}

function isRemoteLocation(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) || value.startsWith('git@');
}
