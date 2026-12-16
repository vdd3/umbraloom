/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Command } from 'commander';
import {
  EngineError,
  parseStagePlan,
  type StageGateResult,
  type StageWorkflow,
  type StageWorkflowStage,
} from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope, resolveSelectedDeliveryId, type CwdScope } from './scope';

interface DeliveryOption {
  delivery?: string;
}

interface PlanOptions extends DeliveryOption {
  file?: string;
}

export class StageCommand implements CliCommand {
  readonly name = 'stage';
  readonly description = 'Manage the delivery stage workflow.';

  attach(program: Command, context: CommandContext): void {
    const stage = program.command(this.name).description(this.description);

    const plan = stage
      .command('plan')
      .description('Inspect or replace the stage plan before the first stage is completed.');

    plan
      .command('show [deliveryId]')
      .description('Show the stage definitions in the current stage plan.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (deliveryId: string | undefined, options: DeliveryOption) => {
        const scope = await resolveCwdScope(context);
        const resolved = await resolvePlanDeliveryId(context, scope, deliveryId, options.delivery);
        const workflow = await context.runtime.stages.get(scope.core, resolved);
        printStagePlan(workflow);
      });

    plan
      .command('set [deliveryId]')
      .description('Replace the stage plan for an active delivery before any stage is done.')
      .requiredOption('-f, --file <path>', 'YAML stage plan file')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (deliveryId: string | undefined, options: PlanOptions) => {
        const scope = await resolveCwdScope(context);
        const resolved = await resolvePlanDeliveryId(context, scope, deliveryId, options.delivery);
        const filePath = resolve(context.cwd, options.file!);
        let content: string;
        try {
          content = await readFile(filePath, 'utf8');
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            throw new EngineError('INVALID_INPUT', `Stage plan file "${filePath}" was not found.`);
          }
          throw error;
        }
        const stagePlan = parseStagePlan(content, `Stage plan file at ${filePath}`);
        const workflow = await context.runtime.stages.setPlan(scope.core, resolved, stagePlan);
        console.log(
          `Set stage plan for delivery "${workflow.deliveryId}" with ${workflow.stages.length} stage(s).`,
        );
        printStagePlan(workflow);
      });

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

async function resolvePlanDeliveryId(
  context: CommandContext,
  scope: CwdScope,
  positional: string | undefined,
  option: string | undefined,
): Promise<string> {
  if (positional !== undefined && option !== undefined && positional !== option) {
    throw new EngineError('INVALID_INPUT', 'Delivery ID was provided twice with different values.');
  }
  return resolveSelectedDeliveryId(context, scope, positional ?? option);
}

function printStagePlan(workflow: StageWorkflow): void {
  console.log(`Stage plan for delivery "${workflow.deliveryId}":`);
  workflow.stages.forEach((stage, index) => {
    console.log(
      `${index + 1}. ${stage.id}  ${stage.title}  spec kinds: ${stage.specKinds.join(' | ')} (${stage.specKindMode})`,
    );
  });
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
