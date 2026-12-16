/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import type { StageGateResult, StageWorkflow, StageWorkflowStage } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope, resolveSelectedDeliveryId } from './scope';

interface DeliveryOption {
  delivery?: string;
}

export class StageCommand implements CliCommand {
  readonly name = 'stage';
  readonly description = 'Manage the delivery stage workflow.';

  attach(program: Command, context: CommandContext): void {
    const stage = program.command(this.name).description(this.description);

    stage
      .command('list')
      .description('List the delivery stage workflow and current stage.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (options: DeliveryOption) => {
        const scope = await resolveCwdScope(context);
        const deliveryId = await resolveSelectedDeliveryId(context, scope, options.delivery);
        const workflow = await context.runtime.stages.get(scope.core, deliveryId);
        printStageList(workflow);
      });

    stage
      .command('show [stageId]')
      .description('Show a stage and its gate readiness. Defaults to the current stage.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (stageId: string | undefined, options: DeliveryOption) => {
        const scope = await resolveCwdScope(context);
        const deliveryId = await resolveSelectedDeliveryId(context, scope, options.delivery);
        const workflow = await context.runtime.stages.get(scope.core, deliveryId);
        const targetStageId =
          stageId ?? workflow.stages.find((item) => item.status === 'active')?.id;
        if (!targetStageId) {
          console.log(`All stages are done for delivery "${workflow.deliveryId}".`);
          console.log('Use `umbraloom stage reopen <stage-id>` to re-enter a stage.');
          return;
        }

        const gate = await context.runtime.stages.gate(scope.core, deliveryId, targetStageId);
        const stageIndex = workflow.stages.findIndex((item) => item.id === targetStageId);
        if (stageIndex < 0) {
          return;
        }
        const targetStage = workflow.stages[stageIndex]!;
        printStage(workflow, stageIndex, targetStage, gate);
      });

    stage
      .command('next')
      .description('Complete the current stage if its gate is ready and advance.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (options: DeliveryOption) => {
        const scope = await resolveCwdScope(context);
        const deliveryId = await resolveSelectedDeliveryId(context, scope, options.delivery);
        const result = await context.runtime.stages.next(scope.core, deliveryId);
        if (result.currentStageId) {
          console.log(
            `Completed stage "${result.completedStageId}"; current stage is "${result.currentStageId}".`,
          );
        } else {
          console.log(`Completed stage "${result.completedStageId}". All stages are done.`);
        }
      });

    stage
      .command('reopen <stageId>')
      .description('Re-enter a stage and reset its later stages.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (stageId: string, options: DeliveryOption) => {
        const scope = await resolveCwdScope(context);
        const deliveryId = await resolveSelectedDeliveryId(context, scope, options.delivery);
        const result = await context.runtime.stages.reopen(scope.core, deliveryId, stageId);
        if (!result.changed) {
          console.log(`Stage "${result.stageId}" is already active.`);
          return;
        }
        console.log(
          `Reopened stage "${result.stageId}"; reset stages: ${result.resetStageIds.join(', ')}.`,
        );
      });
  }
}

function printStageList(workflow: StageWorkflow): void {
  console.log(`Stage workflow for delivery "${workflow.deliveryId}":`);
  const activeIndex = workflow.stages.findIndex((stage) => stage.status === 'active');
  if (activeIndex < 0) {
    console.log(`Current stage: none (${workflow.stages.length}/${workflow.stages.length} done)`);
  } else {
    const active = workflow.stages[activeIndex]!;
    console.log(`Current stage: ${active.id} (${activeIndex + 1}/${workflow.stages.length})`);
  }

  workflow.stages.forEach((stage, index) => {
    const marker = stage.status === 'active' ? '>' : ' ';
    console.log(
      `${marker} ${index + 1}. ${stage.id}  ${stage.title}  [${stage.status}]  spec kinds: ${stage.specKinds.join(' | ')} (${stage.specKindMode})`,
    );
  });
}

function printStage(
  workflow: StageWorkflow,
  stageIndex: number,
  stage: StageWorkflowStage,
  gate: StageGateResult,
): void {
  console.log(`Stage: ${stage.id} (${stageIndex + 1}/${workflow.stages.length})`);
  console.log(`Title: ${stage.title}`);
  if (stage.description) {
    console.log(`Description: ${stage.description}`);
  }
  console.log(`Status: ${stage.status}`);
  console.log(`Spec kinds: ${stage.specKinds.join(' | ')} (${stage.specKindMode})`);
  console.log(`Specs: ${gate.specIds.length > 0 ? gate.specIds.join(', ') : '(none)'}`);
  console.log(
    `Open changes: ${gate.openChangeIds.length > 0 ? gate.openChangeIds.join(', ') : '(none)'}`,
  );
  if (gate.ready) {
    console.log('Gate: ready');
    return;
  }

  console.log('Gate: blocked');
  if (gate.previousStageIdsNotDone.length > 0) {
    console.log(`- Earlier stages are not done: ${gate.previousStageIdsNotDone.join(', ')}`);
  }
  if (gate.missingSpecKinds.length > 0) {
    const kinds = gate.missingSpecKinds.join(', ');
    console.log(
      gate.specKindMode === 'all'
        ? `- Missing specs for kinds: ${kinds}`
        : `- No spec exists for any required kind: ${kinds}`,
    );
  }
  if (gate.openChangeIds.length > 0) {
    console.log(`- Open changes: ${gate.openChangeIds.join(', ')}`);
  }
}
