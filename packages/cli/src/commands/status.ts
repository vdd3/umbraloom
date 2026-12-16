/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import type { ChangeStatus } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope } from './scope';

export class StatusCommand implements CliCommand {
  readonly name = 'status';
  readonly description = 'Show the current Core, project, and selected delivery.';

  attach(program: Command, context: CommandContext): void {
    program
      .command(this.name)
      .description(this.description)
      .action(async () => {
        const scope = await resolveCwdScope(context);
        console.log(`Core: ${scope.core.manifest.id} (${scope.core.manifest.name})`);
        console.log(`Project: ${scope.projectId ?? '(none)'}`);

        const selected = await context.runtime.deliverySelection.current(
          scope.core,
          scope.projectId,
        );
        if (!selected) {
          console.log('Selected delivery: none');
          const active = await context.runtime.deliveries.list(scope.core, {
            projectId: scope.projectId ?? undefined,
          });
          console.log(`Active deliveries: ${active.length}`);
          if (active.length > 0) {
            console.log('Use `umbraloom delivery use <delivery-id>` to select one.');
          }
          return;
        }

        console.log(`Selected delivery: ${selected.id} (${selected.name}) [${selected.status}]`);
        console.log(`Projects: ${selected.projectIds.join(', ')}`);
        const workflow = await context.runtime.stages.get(scope.core, selected.id);
        const activeStageIndex = workflow.stages.findIndex((stage) => stage.status === 'active');
        if (activeStageIndex >= 0) {
          const activeStage = workflow.stages[activeStageIndex]!;
          console.log(
            `Stage: ${activeStage.id} (${activeStageIndex + 1}/${workflow.stages.length}) [active]`,
          );
        } else {
          console.log(`Stage: complete (${workflow.stages.length}/${workflow.stages.length})`);
        }
        const modules = Object.entries(selected.moduleVersions).sort(([left], [right]) =>
          left.localeCompare(right),
        );
        console.log(
          modules.length > 0
            ? `Modules: ${modules.map(([moduleId, version]) => `${moduleId}@${version}`).join(', ')}`
            : 'Modules: none',
        );

        const specs = await context.runtime.specs.list(scope.core);
        const scopedSpecs = specs.filter((item) =>
          item.scope.type === 'delivery'
            ? item.scope.deliveryId === selected.id
            : selected.projectIds.includes(item.scope.projectId),
        );
        console.log(`Specs: ${scopedSpecs.length}`);

        const changes = await context.runtime.changes.list(scope.core, {
          deliveryId: selected.id,
        });
        const counts: Record<ChangeStatus, number> = {
          proposed: 0,
          applied: 0,
          verified: 0,
          merged: 0,
        };
        for (const change of changes) {
          counts[change.status] += 1;
        }
        console.log(
          `Changes: proposed ${counts.proposed}, applied ${counts.applied}, verified ${counts.verified}, merged ${counts.merged}`,
        );
        const sourceCount = (await context.runtime.sources.listForDelivery(scope.core, selected.id))
          .length;
        const openTaskCount = (
          await context.runtime.tasks.list(scope.core, { deliveryId: selected.id, status: 'open' })
        ).length;
        console.log(`Sources: ${sourceCount}`);
        console.log(`Open tasks: ${openTaskCount}`);
      });
  }
}
