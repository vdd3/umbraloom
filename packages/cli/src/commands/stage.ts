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
  type SpecMeta,
  type StageDefinition,
  type StageTemplate,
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
  readonly description = 'Inspect and customize the delivery stage template.';

  attach(program: Command, context: CommandContext): void {
    const stage = program.command(this.name).description(this.description);

    const plan = stage
      .command('plan')
      .description('Inspect or replace the delivery stage template.');

    plan
      .command('show [deliveryId]')
      .description('Show the stages in the current stage template.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (deliveryId: string | undefined, options: DeliveryOption) => {
        const scope = await resolveCwdScope(context);
        const resolved = await resolvePlanDeliveryId(context, scope, deliveryId, options.delivery);
        const template = await context.runtime.stages.get(scope.core, resolved);
        printStagePlan(template);
      });

    plan
      .command('set [deliveryId]')
      .description('Replace the delivery stage template. The template is guidance, not a gate.')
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
        const template = await context.runtime.stages.setPlan(scope.core, resolved, stagePlan);
        console.log(
          `Set stage template for delivery "${template.deliveryId}" with ${template.stages.length} stage(s).`,
        );
        printStagePlan(template);
      });

    stage
      .command('list')
      .description('List the delivery stage template and matching specifications.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (options: DeliveryOption) => {
        const scope = await resolveCwdScope(context);
        const deliveryId = await resolveSelectedDeliveryId(context, scope, options.delivery);
        const template = await context.runtime.stages.get(scope.core, deliveryId);
        const specs = await deliverySpecs(context, scope, deliveryId);
        printStageList(template, specs);
      });

    stage
      .command('show [stageId]')
      .description('Show one stage template entry, or the whole template when no stage is given.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (stageId: string | undefined, options: DeliveryOption) => {
        const scope = await resolveCwdScope(context);
        const deliveryId = await resolveSelectedDeliveryId(context, scope, options.delivery);
        const template = await context.runtime.stages.get(scope.core, deliveryId);
        const specs = await deliverySpecs(context, scope, deliveryId);
        if (stageId === undefined) {
          printStageList(template, specs);
          return;
        }

        const stageIndex = template.stages.findIndex((item) => item.id === stageId);
        if (stageIndex < 0) {
          throw new EngineError(
            'STAGE_NOT_FOUND',
            `Stage "${stageId}" was not found in delivery "${deliveryId}".`,
            'Run `umbraloom stage list` to see the current stage template.',
          );
        }
        printStage(template, stageIndex, template.stages[stageIndex]!, specs);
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

async function deliverySpecs(
  context: CommandContext,
  scope: CwdScope,
  deliveryId: string,
): Promise<SpecMeta[]> {
  const delivery = await context.runtime.deliveries.get(scope.core, deliveryId);
  return (await context.runtime.specs.list(scope.core)).filter((spec) =>
    spec.scope.type === 'delivery'
      ? spec.scope.deliveryId === delivery.id
      : delivery.projectIds.includes(spec.scope.projectId),
  );
}

function printStagePlan(template: StageTemplate): void {
  console.log(`Stage template for delivery "${template.deliveryId}":`);
  template.stages.forEach((stage, index) => {
    console.log(
      `${index + 1}. ${stage.id}  ${stage.title}  spec kinds: ${stage.specKinds.join(' | ')} (${stage.specKindMode})`,
    );
  });
}

function printStageList(template: StageTemplate, specs: readonly SpecMeta[]): void {
  console.log(`Stage template for delivery "${template.deliveryId}":`);
  template.stages.forEach((stage, index) => {
    const matching = specs
      .filter((spec) => stage.specKinds.includes(spec.kind))
      .map((spec) => spec.id);
    const specText = matching.length > 0 ? matching.join(', ') : '(none yet)';
    console.log(
      `${index + 1}. ${stage.id}  ${stage.title}  spec kinds: ${stage.specKinds.join(' | ')} (${stage.specKindMode})  specs: ${specText}`,
    );
  });
}

function printStage(
  template: StageTemplate,
  stageIndex: number,
  stage: StageDefinition,
  specs: readonly SpecMeta[],
): void {
  console.log(`Stage: ${stage.id} (${stageIndex + 1}/${template.stages.length})`);
  console.log(`Title: ${stage.title}`);
  if (stage.description) {
    console.log(`Description: ${stage.description}`);
  }
  console.log(`Spec kinds: ${stage.specKinds.join(' | ')} (${stage.specKindMode})`);
  const matching = specs
    .filter((spec) => stage.specKinds.includes(spec.kind))
    .map((spec) => spec.id);
  console.log(`Specs: ${matching.length > 0 ? matching.join(', ') : '(none yet)'}`);
  console.log('Template only: no status or gate is tracked for this stage.');
}
