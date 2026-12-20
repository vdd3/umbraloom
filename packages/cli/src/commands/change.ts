/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Command } from 'commander';
import {
  EngineError,
  diagnoseChangePlan,
  parseChangeDraft,
  parseChangeRevision,
  type Change,
  type ChangeTarget,
  type Evidence,
  type TraceEntity,
} from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope, resolveSelectedDeliveryId } from './scope';

interface CreateOptions {
  delivery?: string;
  file: string;
  id?: string;
}

interface ListOptions {
  delivery?: string;
}

interface ReviseOptions {
  file: string;
}

interface EvidenceOptions {
  summary: string;
  kind: string;
  command?: string;
  url?: string;
}

export class ChangeCommand implements CliCommand {
  readonly name = 'change';
  readonly description = 'Manage change proposals and implementation plans.';

  attach(program: Command, context: CommandContext): void {
    const change = program.command(this.name).description(this.description);

    change
      .command('create')
      .description('Create a proposed change from a YAML change file.')
      .requiredOption('-f, --file <path>', 'YAML change file')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .option('-i, --id <id>', 'Change ID')
      .action(async (options: CreateOptions) => {
        const scope = await resolveCwdScope(context);
        const deliveryId = await resolveSelectedDeliveryId(context, scope, options.delivery);

        const filePath = resolve(context.cwd, options.file);
        let content: string;
        try {
          content = await readFile(filePath, 'utf8');
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            throw new EngineError('INVALID_INPUT', `Change file "${filePath}" was not found.`);
          }
          throw error;
        }

        const draft = parseChangeDraft(content, `Change file at ${filePath}`);
        const created = await context.runtime.changes.create(scope.core, {
          deliveryId,
          draft,
          id: options.id,
        });
        console.log(
          `Created change "${created.title}" (${created.id}) with status "${created.status}" for delivery "${created.deliveryId}".`,
        );
      });

    change
      .command('list')
      .description('List changes.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (options: ListOptions) => {
        const scope = await resolveCwdScope(context);
        const selected = await context.runtime.deliverySelection.current(
          scope.core,
          scope.projectId,
          scope.branch,
        );
        const deliveryId = options.delivery ?? selected?.id;
        const changes = await context.runtime.changes.list(scope.core, {
          deliveryId,
        });

        if (changes.length === 0) {
          console.log('No changes found.');
          return;
        }

        for (const item of changes) {
          console.log(
            `${item.id}  [${item.status}]  ${item.title}  (delivery: ${item.deliveryId})`,
          );
        }
      });

    change
      .command('show <changeId>')
      .description('Show a change, its specification targets, and its task plan.')
      .action(async (changeId: string) => {
        const scope = await resolveCwdScope(context);
        const item = await context.runtime.changes.get(scope.core, changeId);
        const evidence = await context.runtime.evidence.list(scope.core, { changeId: item.id });
        printChange(item, evidence);
        const events = await context.runtime.events.list(scope.core, { changeId: item.id });
        if (events.length > 0) {
          console.log('Events:');
          for (const event of events) {
            console.log(
              `  ${event.occurredAt}  ${event.type}${event.actor ? `  (${event.actor})` : ''}`,
            );
          }
        }
        await printTrace(context, scope, { kind: 'change', id: item.id });
      });

    change
      .command('apply <changeId>')
      .description('Mark a proposed change as applied and ready for implementation.')
      .action(async (changeId: string) => {
        const scope = await resolveCwdScope(context);
        const applied = await context.runtime.changes.apply(scope.core, changeId);
        console.log(`Applied change "${applied.id}" (${applied.status}).`);
      });

    change
      .command('revise <changeId>')
      .description('Revise the title, targets, or task plan of a non-merged change.')
      .requiredOption('-f, --file <path>', 'YAML revision file')
      .action(async (changeId: string, options: ReviseOptions) => {
        const scope = await resolveCwdScope(context);
        const filePath = resolve(context.cwd, options.file);
        let content: string;
        try {
          content = await readFile(filePath, 'utf8');
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            throw new EngineError('INVALID_INPUT', `Revision file "${filePath}" was not found.`);
          }
          throw error;
        }
        const revision = parseChangeRevision(content, `Revision file at ${filePath}`);
        const revised = await context.runtime.changes.revise(scope.core, changeId, revision);
        console.log(`Revised change "${revised.id}" (${revised.status}).`);
        printPlanWarnings(revised);
      });

    change
      .command('evidence <changeId>')
      .description('Record optional verification evidence for a change.')
      .requiredOption('-s, --summary <text>', 'Verification result summary')
      .option('-k, --kind <kind>', 'Evidence kind', 'test')
      .option('-c, --command <command>', 'Verification command')
      .option('-u, --url <url>', 'Result or CI link')
      .action(async (changeId: string, options: EvidenceOptions) => {
        const scope = await resolveCwdScope(context);
        const change = await context.runtime.changes.get(scope.core, changeId);
        const evidence = await context.runtime.evidence.add(scope.core, {
          deliveryId: change.deliveryId,
          changeId: change.id,
          kind: options.kind,
          summary: options.summary,
          command: options.command,
          url: options.url,
        });
        console.log(`Recorded evidence "${evidence.id}" for change "${change.id}".`);
      });

    change
      .command('verify <changeId>')
      .description('Verify an applied change and merge its targets into the current specs.')
      .action(async (changeId: string) => {
        const scope = await resolveCwdScope(context);
        const verified = await context.runtime.changes.verify(scope.core, changeId);
        console.log(`Verified and merged change "${verified.id}" (${verified.status}).`);
        printPlanWarnings(verified);
        await printStaleSpecs(context, scope, verified.deliveryId);
      });
  }
}

function printChange(change: Change, evidence: readonly Evidence[] = []): void {
  console.log(`Change: ${change.id}`);
  console.log(`Delivery: ${change.deliveryId}`);
  console.log(`Title: ${change.title}`);
  console.log(`Status: ${change.status}`);
  if (change.description) {
    console.log(`Description: ${change.description}`);
  }

  console.log('Targets:');
  for (const target of change.targets) {
    console.log(`  ${formatTarget(target)}`);
  }

  console.log('Tasks:');
  if (change.tasks.length === 0) {
    console.log('  (none)');
  } else {
    for (const task of change.tasks) {
      const project = task.projectId ? `; project ${task.projectId}` : '';
      const specs = task.specIds.length > 0 ? `; specs ${task.specIds.join(', ')}` : '';
      console.log(
        `  ${task.id} [${task.status}] ${task.title}${project}${specs}${task.evidence.length > 0 ? `; evidence ${task.evidence.join(', ')}` : ''}`,
      );
    }
  }
  printPlanWarnings(change);

  console.log('Evidence:');
  if (evidence.length === 0) {
    console.log('  (none)');
  } else {
    for (const item of evidence) {
      const command = item.command ? `; command ${item.command}` : '';
      const url = item.url ? `; url ${item.url}` : '';
      console.log(
        `  ${item.id} [${item.kind}] ${item.summary}${command}${url} (${item.createdAt})`,
      );
    }
  }

  console.log(`Created: ${change.createdAt}`);
  console.log(`Updated: ${change.updatedAt}`);
  if (change.appliedAt) {
    console.log(`Applied: ${change.appliedAt}`);
  }
  if (change.verifiedAt) {
    console.log(`Verified: ${change.verifiedAt}`);
  }
  if (change.mergedAt) {
    console.log(`Merged: ${change.mergedAt}`);
  }
}

function printPlanWarnings(change: Change): void {
  const diagnostics = diagnoseChangePlan(change);
  if (diagnostics.warnings.length === 0) {
    return;
  }
  console.log('Plan warnings (non-blocking):');
  for (const warning of diagnostics.warnings) {
    console.log(`  ${warning}`);
  }
}

function formatTarget(target: ChangeTarget): string {
  const basis = formatBasisInputs(target.basis);
  if (target.action === 'update') {
    return `update ${target.specId} (base version ${target.baseVersion})${basis}`;
  }

  const scope =
    target.scope.type === 'delivery'
      ? `delivery:${target.scope.deliveryId}`
      : `project:${target.scope.projectId}`;
  return `add ${target.specId} "${target.title}" [${target.kind}; ${scope}]${basis}`;
}

function formatBasisInputs(basis: ChangeTarget['basis'] | undefined): string {
  if (basis === undefined || basis.length === 0) {
    return '';
  }
  return `; basis: ${basis.map((reference) => `${reference.type}:${reference.id}`).join(', ')}`;
}

async function printStaleSpecs(
  context: CommandContext,
  scope: Awaited<ReturnType<typeof resolveCwdScope>>,
  deliveryId: string,
): Promise<void> {
  const stale = await context.runtime.specGraph.stale(scope.core, { deliveryId });
  if (stale.length === 0) {
    return;
  }
  console.log('Stale specs (advisory, not blocking):');
  for (const item of stale) {
    console.log(`  ${item.specId}  v${item.version}  [${item.kind}]  ${item.title}`);
  }
  console.log(
    `Inspect with \`umbraloom spec stale --delivery ${deliveryId}\` and update the affected specs through a new change.`,
  );
}

async function printTrace(
  context: CommandContext,
  scope: Awaited<ReturnType<typeof resolveCwdScope>>,
  from: TraceEntity,
): Promise<void> {
  const links = await context.runtime.traces.list(scope.core, { from });
  if (links.length === 0) {
    return;
  }

  console.log('Trace:');
  for (const link of links) {
    console.log(`  ${link.relation} -> ${link.to.kind}:${link.to.id}`);
  }
}
