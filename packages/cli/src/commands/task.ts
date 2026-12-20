/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { EngineError } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope } from './scope';

interface ListOptions {
  delivery?: string;
  project?: string;
  status?: string;
  stage?: string;
  kind?: string;
}

export class TaskCommand implements CliCommand {
  readonly name = 'task';
  readonly description = 'Inspect and complete delivery tasks.';

  attach(program: Command, context: CommandContext): void {
    const task = program.command(this.name).description(this.description);

    task
      .command('list')
      .description('List delivery tasks.')
      .option('-d, --delivery <id>', 'Delivery ID')
      .option('-p, --project <id>', 'Project ID')
      .option('-s, --status <status>', 'Task status: open, done, cancelled')
      .option('--stage <id>', 'Stage ID')
      .option('-k, --kind <kind>', 'Task kind')
      .action(async (options: ListOptions) => {
        const scope = await resolveCwdScope(context);
        const selected = await context.runtime.deliverySelection.current(
          scope.core,
          scope.projectId,
          scope.branch,
        );
        const deliveryId = options.delivery ?? selected?.id;
        const tasks = await context.runtime.tasks.list(scope.core, {
          deliveryId,
          projectId: options.project,
          status: parseStatus(options.status),
          stageId: options.stage,
          kind: options.kind,
        });
        if (tasks.length === 0) {
          console.log('No tasks found.');
          return;
        }
        for (const item of tasks) {
          const project = item.projectId ? `  project: ${item.projectId}` : '';
          const stage = item.stageId ? `  stage: ${item.stageId}` : '';
          console.log(
            `${item.id}  [${item.status}]  [${item.kind}]  ${item.title}  (delivery: ${item.deliveryId})${project}${stage}`,
          );
        }
      });

    task
      .command('show <taskId>')
      .description('Show a task.')
      .action(async (taskId: string) => {
        const scope = await resolveCwdScope(context);
        const item = await context.runtime.tasks.get(scope.core, taskId);
        console.log(`Task: ${item.id}`);
        console.log(`Title: ${item.title}`);
        console.log(`Kind: ${item.kind}`);
        console.log(`Status: ${item.status}`);
        console.log(`Delivery: ${item.deliveryId}`);
        console.log(`Project: ${item.projectId ?? '(none)'}`);
        console.log(`Stage: ${item.stageId ?? '(none)'}`);
        console.log(`Spec kinds: ${item.specKinds.join(' | ') || '(none)'} (${item.specKindMode})`);
        console.log(`Description: ${item.description || '(none)'}`);
        console.log(`Created: ${item.createdAt}`);
        console.log(`Updated: ${item.updatedAt}`);
        if (item.completedAt) {
          console.log(`Completed: ${item.completedAt}`);
        }
      });

    task
      .command('complete <taskId>')
      .description('Mark an open task as done.')
      .action(async (taskId: string) => {
        const scope = await resolveCwdScope(context);
        const completed = await context.runtime.tasks.complete(scope.core, taskId);
        console.log(`Completed task "${completed.id}" (${completed.title}).`);
      });

    task
      .command('cancel <taskId>')
      .description('Cancel an open task.')
      .action(async (taskId: string) => {
        const scope = await resolveCwdScope(context);
        const cancelled = await context.runtime.tasks.cancel(scope.core, taskId);
        console.log(`Cancelled task "${cancelled.id}" (${cancelled.title}).`);
      });
  }
}

function parseStatus(value: string | undefined): 'open' | 'done' | 'cancelled' | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === 'open' || value === 'done' || value === 'cancelled') {
    return value;
  }
  throw new EngineError('INVALID_INPUT', 'Task status must be open, done, or cancelled.');
}
