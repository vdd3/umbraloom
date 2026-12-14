/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Command } from 'commander';
import {
  EngineError,
  parseChangeDraft,
  type Change,
  type ChangeTarget,
  type TraceEntity,
} from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope } from './scope';

interface CreateOptions {
  delivery?: string;
  file: string;
  id?: string;
}

interface ListOptions {
  delivery?: string;
}

interface ApproveOptions {
  by: string;
}

export class ChangeCommand implements CliCommand {
  readonly name = 'change';
  readonly description = 'Manage change proposals.';

  attach(program: Command, context: CommandContext): void {
    const change = program.command(this.name).description(this.description);

    change
      .command('create')
      .description('Create a proposed change from a YAML change file.')
      .requiredOption('--file <path>', 'YAML change file')
      .option('--delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .option('--id <id>', 'Change ID')
      .action(async (options: CreateOptions) => {
        const scope = await resolveCwdScope(context);
        const selected = await context.runtime.deliverySelection.current(
          scope.core,
          scope.projectId,
        );
        const deliveryId = options.delivery ?? selected?.id;
        if (!deliveryId) {
          throw new EngineError(
            'NO_SELECTED_DELIVERY',
            'No delivery is selected for the current context.',
            'Run `umbraloom delivery list`, then `umbraloom delivery use <delivery-id>`, or pass --delivery <id>.',
          );
        }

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
      .option('--delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (options: ListOptions) => {
        const scope = await resolveCwdScope(context);
        const selected = await context.runtime.deliverySelection.current(
          scope.core,
          scope.projectId,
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
      .description('Show a change and its specification targets.')
      .action(async (changeId: string) => {
        const scope = await resolveCwdScope(context);
        const item = await context.runtime.changes.get(scope.core, changeId);
        printChange(item);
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
      .command('approve <changeId>')
      .description('Approve the current content of a change.')
      .option('--by <name>', 'Approver label', 'local')
      .action(async (changeId: string, options: ApproveOptions) => {
        const scope = await resolveCwdScope(context);
        const approved = await context.runtime.changes.approve(scope.core, changeId, options.by);
        console.log(`Approved change "${approved.id}" (${approved.title}).`);
      });

    change
      .command('apply <changeId>')
      .description('Mark an approved change as applied.')
      .action(async (changeId: string) => {
        const scope = await resolveCwdScope(context);
        const applied = await context.runtime.changes.apply(scope.core, changeId);
        console.log(`Applied change "${applied.id}" (${applied.status}).`);
      });

    change
      .command('verify <changeId>')
      .description('Mark an applied change as verified.')
      .action(async (changeId: string) => {
        const scope = await resolveCwdScope(context);
        const verified = await context.runtime.changes.verify(scope.core, changeId);
        console.log(`Verified change "${verified.id}" (${verified.status}).`);
      });

    change
      .command('archive <changeId>')
      .description('Archive a verified change and merge its spec deltas.')
      .action(async (changeId: string) => {
        const scope = await resolveCwdScope(context);
        const archived = await context.runtime.changes.archive(scope.core, changeId);
        console.log(`Archived change "${archived.id}" (${archived.status}).`);
      });
  }
}

function printChange(change: Change): void {
  console.log(`Change: ${change.id}`);
  console.log(`Delivery: ${change.deliveryId}`);
  console.log(`Title: ${change.title}`);
  console.log(`Status: ${change.status}`);
  if (change.description) {
    console.log(`Description: ${change.description}`);
  }

  if (change.approval) {
    console.log(
      `Approval: ${change.approval.approvedBy} at ${change.approval.approvedAt} (hash ${change.approval.contentHash})`,
    );
  } else {
    console.log('Approval: none');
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
      console.log(
        `  ${task.id} [${task.status}] ${task.title}${project}${task.evidence.length > 0 ? `; evidence ${task.evidence.join(', ')}` : ''}`,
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
  if (change.archivedAt) {
    console.log(`Archived: ${change.archivedAt}`);
  }
}

function formatTarget(target: ChangeTarget): string {
  if (target.action === 'update') {
    return `update ${target.specId} (base version ${target.baseVersion})`;
  }

  const scope =
    target.scope.type === 'delivery'
      ? `delivery:${target.scope.deliveryId}`
      : `project:${target.scope.projectId}`;
  return `add ${target.specId} "${target.title}" [${target.kind}; ${scope}]`;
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
