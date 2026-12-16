/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { EngineError, type SpecScope } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope } from './scope';

interface ListOptions {
  kind?: string;
  project?: string;
  delivery?: string;
}

interface ShowOptions {
  version?: string;
}

export class SpecCommand implements CliCommand {
  readonly name = 'spec';
  readonly description = 'Query current specifications.';

  attach(program: Command, context: CommandContext): void {
    const spec = program.command(this.name).description(this.description);

    spec
      .command('list')
      .description('List current specifications in the current Core.')
      .option('-k, --kind <kind>', 'Filter by spec kind')
      .option('-p, --project <id>', 'Filter by project scope')
      .option('-d, --delivery <id>', 'Filter by delivery membership')
      .action(async (options: ListOptions) => {
        const scope = await resolveCwdScope(context);
        let specs = await context.runtime.specs.list(scope.core);

        if (options.kind) {
          specs = specs.filter((item) => item.kind === options.kind);
        }
        if (options.project) {
          specs = specs.filter(
            (item) => item.scope.type === 'project' && item.scope.projectId === options.project,
          );
        }
        if (options.delivery) {
          const delivery = await context.runtime.deliveries.get(scope.core, options.delivery);
          specs = specs.filter((item) =>
            item.scope.type === 'delivery'
              ? item.scope.deliveryId === delivery.id
              : delivery.projectIds.includes(item.scope.projectId),
          );
        }

        if (specs.length === 0) {
          console.log('No specs found.');
          return;
        }

        for (const item of specs) {
          console.log(
            `${item.id}  v${item.currentVersion}  [${item.kind}]  ${item.title}  (${formatScope(item.scope)})`,
          );
        }
      });

    spec
      .command('show <specId>')
      .description('Show a specification and a selected version.')
      .option('-v, --version <version>', 'Spec version number')
      .action(async (specId: string, options: ShowOptions) => {
        const scope = await resolveCwdScope(context);
        const version = options.version === undefined ? undefined : parseVersion(options.version);
        const document = await context.runtime.specs.get(scope.core, specId, version);

        console.log(`Spec: ${document.meta.id}`);
        console.log(`Title: ${document.meta.title}`);
        console.log(`Kind: ${document.meta.kind}`);
        console.log(`Scope: ${formatScope(document.meta.scope)}`);
        console.log(`Current version: ${document.meta.currentVersion}`);
        console.log(`Selected version: ${document.version.version}`);
        console.log(`Source change: ${document.version.changeId}`);
        console.log(`Version created: ${document.version.createdAt}`);
        console.log('Content:');
        console.log(document.version.content);
      });
  }
}

function formatScope(scope: SpecScope): string {
  return scope.type === 'delivery' ? `delivery:${scope.deliveryId}` : `project:${scope.projectId}`;
}

function parseVersion(value: string): number {
  const version = Number(value);
  if (!Number.isInteger(version) || version < 1) {
    throw new EngineError(
      'INVALID_INPUT',
      `Spec version "${value}" is invalid.`,
      'Use a positive integer.',
    );
  }
  return version;
}
