/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { EngineError, type SpecBasisReference, type SpecScope } from '@umbraloom/engine';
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

interface StaleOptions {
  kind?: string;
  project?: string;
  delivery?: string;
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
        const freshness = await context.runtime.specGraph.freshness(scope.core, specId, version);

        console.log(`Spec: ${document.meta.id}`);
        console.log(`Title: ${document.meta.title}`);
        console.log(`Kind: ${document.meta.kind}`);
        console.log(`Scope: ${formatScope(document.meta.scope)}`);
        console.log(`Current version: ${document.meta.currentVersion}`);
        console.log(`Selected version: ${document.version.version}`);
        console.log(`Source change: ${document.version.changeId}`);
        console.log(`Version created: ${document.version.createdAt}`);
        console.log('Basis:');
        if (freshness.basis.length === 0) {
          console.log('  (none)');
        } else {
          for (const basis of freshness.basis) {
            console.log(
              `  ${formatBasis(basis.reference)}  ${basis.stale ? `stale: ${basis.reason}` : 'current'}`,
            );
          }
        }
        console.log(`Freshness: ${freshness.stale ? 'stale' : 'current'}`);
        console.log('Content:');
        console.log(document.version.content);
      });

    spec
      .command('stale')
      .description('List specifications whose basis has changed since their version was created.')
      .option('-k, --kind <kind>', 'Filter by spec kind')
      .option('-p, --project <id>', 'Filter by project scope')
      .option('-d, --delivery <id>', 'Filter by delivery membership')
      .action(async (options: StaleOptions) => {
        const scope = await resolveCwdScope(context);
        const stale = await context.runtime.specGraph.stale(scope.core, {
          kind: options.kind,
          projectId: options.project,
          deliveryId: options.delivery,
        });
        if (stale.length === 0) {
          console.log('No stale specs.');
          return;
        }

        for (const item of stale) {
          const reasons = item.basis
            .filter((basis) => basis.stale)
            .map((basis) => basis.reason)
            .filter((reason): reason is string => reason !== null);
          console.log(
            `${item.specId}  v${item.version}  [${item.kind}]  ${item.title}  (${formatScope(item.scope)})`,
          );
          for (const reason of reasons) {
            console.log(`    ${reason}`);
          }
        }
      });

    spec
      .command('impact <specId>')
      .description('List current specifications that depend on a specification.')
      .action(async (specId: string) => {
        const scope = await resolveCwdScope(context);
        const report = await context.runtime.specGraph.impact(scope.core, specId);
        console.log(`Impact of spec "${report.specId}" (v${report.version}):`);
        if (report.entries.length === 0) {
          console.log('  No downstream specs reference this spec.');
          return;
        }

        for (const entry of report.entries) {
          const relation = entry.distance === 1 ? 'direct' : `via ${entry.via.join(' > ')}`;
          const stale = entry.stale ? '  [stale]' : '';
          console.log(
            `  ${entry.specId}  v${entry.version}  [${entry.kind}]  ${entry.title}  (${formatScope(entry.scope)})  ${relation}${stale}`,
          );
        }
      });
  }
}

function formatScope(scope: SpecScope): string {
  return scope.type === 'delivery' ? `delivery:${scope.deliveryId}` : `project:${scope.projectId}`;
}

function formatBasis(reference: SpecBasisReference): string {
  if (reference.type === 'spec' || reference.type === 'source') {
    return `${reference.type}:${reference.id}@v${reference.version}`;
  }
  return `${reference.type}:${reference.id}@${reference.revision.slice(0, 10)}`;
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
