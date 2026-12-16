/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { EngineError } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope } from './scope';

interface CreateOptions {
  projects?: string;
  id?: string;
}

interface ListOptions {
  all?: boolean;
  project?: string;
}

interface ArchiveOptions {
  note?: string;
}

export class DeliveryCommand implements CliCommand {
  readonly name = 'delivery';
  readonly description = 'Manage deliveries.';

  attach(program: Command, context: CommandContext): void {
    const delivery = program.command(this.name).description(this.description);

    delivery
      .command('create <name>')
      .description('Create a delivery for one or more projects.')
      .option('-p, --projects <ids>', 'Comma-separated project IDs')
      .option('-i, --id <id>', 'Delivery ID')
      .action(async (name: string, options: CreateOptions) => {
        const scope = await resolveCwdScope(context);
        const projectIds =
          options.projects !== undefined
            ? options.projects
                .split(',')
                .map((value) => value.trim())
                .filter(Boolean)
            : scope.projectId
              ? [scope.projectId]
              : [];

        if (projectIds.length === 0) {
          throw new EngineError(
            'INVALID_INPUT',
            'A delivery needs at least one project.',
            'Run `umbraloom project add` in a project, or pass --projects <id,id>.',
          );
        }

        const created = await context.runtime.deliveries.create(scope.core, {
          name,
          projectIds,
          id: options.id,
        });

        const canSelect = scope.projectId === null || created.projectIds.includes(scope.projectId);
        if (canSelect) {
          await context.runtime.deliverySelection.use(scope.core, scope.projectId, created.id);
        }

        console.log(
          `Created delivery "${created.name}" (${created.id}) for ${created.projectIds.length} project(s)${canSelect ? '; selected for the current context' : ''}.`,
        );
      });

    delivery
      .command('list')
      .description('List deliveries in the current Core and project context.')
      .option('-a, --all', 'Include archived deliveries')
      .option('-p, --project <id>', 'Filter by project ID')
      .action(async (options: ListOptions) => {
        const scope = await resolveCwdScope(context);
        const projectFilter = options.project ?? scope.projectId ?? undefined;
        const deliveries = await context.runtime.deliveries.list(scope.core, {
          projectId: projectFilter,
          includeArchived: options.all === true,
        });
        const selected = await context.runtime.deliverySelection.current(
          scope.core,
          scope.projectId,
        );

        if (deliveries.length === 0) {
          console.log('No deliveries found.');
          return;
        }

        for (const item of deliveries) {
          const marker = item.id === selected?.id ? '*' : ' ';
          console.log(
            `${marker} ${item.id}  ${item.name}  [${item.status}]  projects: ${item.projectIds.join(', ')}`,
          );
        }
      });

    delivery
      .command('show <deliveryId>')
      .description('Show delivery details and pinned module versions.')
      .action(async (deliveryId: string) => {
        const scope = await resolveCwdScope(context);
        const item = await context.runtime.deliveries.get(scope.core, deliveryId);
        console.log(`Delivery: ${item.id}`);
        console.log(`Name: ${item.name}`);
        console.log(`Status: ${item.status}`);
        if (item.archiveNote) {
          console.log(`Archive note: ${item.archiveNote}`);
        }
        console.log(`Projects: ${item.projectIds.join(', ')}`);
        const modules = Object.entries(item.moduleVersions).sort(([left], [right]) =>
          left.localeCompare(right),
        );
        if (modules.length === 0) {
          console.log('Modules: none');
        } else {
          console.log('Modules:');
          for (const [moduleId, version] of modules) {
            console.log(`  ${moduleId}@${version}`);
          }
        }
        console.log(`Created: ${item.createdAt}`);
        console.log(`Updated: ${item.updatedAt}`);
      });

    delivery
      .command('use <deliveryId>')
      .description('Select the active delivery for the current Core/project context.')
      .action(async (deliveryId: string) => {
        const scope = await resolveCwdScope(context);
        const selected = await context.runtime.deliverySelection.use(
          scope.core,
          scope.projectId,
          deliveryId,
        );
        console.log(`Selected delivery "${selected.name}" (${selected.id}).`);
      });

    delivery
      .command('add-project <deliveryId> <projectId>')
      .description('Add a project to an active delivery and generate onboarding tasks.')
      .action(async (deliveryId: string, projectId: string) => {
        const scope = await resolveCwdScope(context);
        const result = await context.runtime.deliveryLifecycle.addProject(
          scope.core,
          deliveryId,
          projectId,
        );
        console.log(`Added project "${projectId}" to delivery "${result.delivery.id}".`);
        if (result.tasks.length === 0) {
          console.log('No onboarding tasks were needed.');
          return;
        }
        console.log(`Created ${result.tasks.length} onboarding task(s):`);
        for (const task of result.tasks) {
          console.log(`  ${task.id}  [${task.status}]  ${task.title}`);
        }
      });

    delivery
      .command('archive <deliveryId>')
      .description('Archive a completed delivery and clear local selections for it.')
      .option('-n, --note <text>', 'Optional completion note')
      .action(async (deliveryId: string, options: ArchiveOptions) => {
        const scope = await resolveCwdScope(context);
        const archived = await context.runtime.deliveryLifecycle.archive(
          scope.core,
          deliveryId,
          options.note,
        );
        await context.runtime.deliverySelection.forgetDelivery(archived.id);
        console.log(`Archived delivery "${archived.name}" (${archived.id}).`);
      });
  }
}
