/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Command } from 'commander';
import {
  businessLogicDeltaSchema,
  parseYamlWithSchema,
  type BusinessRule,
} from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope } from './scope';

interface ShowOptions {
  all?: boolean | undefined;
  project?: string | undefined;
}

interface ApplyOptions {
  file: string;
}

export class BusinessCommand implements CliCommand {
  readonly name = 'business';
  readonly description = 'Manage Core-level business logic.';

  attach(program: Command, context: CommandContext): void {
    const business = program.command(this.name).description(this.description);

    business
      .command('show')
      .description('Show the current overall business logic.')
      .option('-a, --all', 'Show all rules instead of the current project view')
      .option('-p, --project <id>', 'Filter rules by project ID')
      .action(async (options: ShowOptions) => {
        const scope = await resolveCwdScope(context);
        const current = await context.runtime.businessLogic.current(scope.core);
        if (!current) {
          console.log('No business logic has been recorded in this Core.');
          return;
        }

        console.log(`Business logic: v${current.version}`);
        console.log(
          `Source: ${current.source}${current.deliveryId ? ` (${current.deliveryId})` : ''}`,
        );
        console.log(
          `Projects: ${current.projectIds.length > 0 ? current.projectIds.join(', ') : '(none)'}`,
        );
        console.log(`Rules: ${current.rules.length}`);

        const projectId = options.all ? undefined : (options.project ?? scope.projectId);
        const rules = projectId
          ? current.rules.filter(
              (rule) => rule.projectIds.length === 0 || rule.projectIds.includes(projectId),
            )
          : current.rules;
        if (projectId) {
          console.log(
            `Project ${projectId}: ${current.projectIds.includes(projectId) ? 'initialized' : 'not initialized'}`,
          );
          console.log(`Project rules: ${rules.length}`);
        }
        if (rules.length === 0) {
          console.log('Rules (none)');
          return;
        }

        console.log('Rules:');
        for (const rule of rules) {
          printRule(rule);
        }
      });

    business
      .command('apply')
      .description('Apply a business logic delta to the current Core.')
      .requiredOption('-f, --file <path>', 'YAML business delta file')
      .action(async (options: ApplyOptions) => {
        const scope = await resolveCwdScope(context);
        const filePath = resolve(context.cwd, options.file);
        const content = await readFile(filePath, 'utf8');
        const delta = parseYamlWithSchema(
          content,
          businessLogicDeltaSchema,
          `Business delta at ${filePath}`,
          'BUSINESS_LOGIC_INVALID',
        );
        const version = await context.runtime.businessLogic.apply(scope.core, delta);
        console.log(
          `Applied business logic v${version.version} (${version.source}, ${version.rules.length} rule(s)).`,
        );
      });
  }
}

function printRule(rule: BusinessRule): void {
  console.log(`- ${rule.id} [${rule.kind}] ${rule.title}`);
  console.log(
    `  projects: ${rule.projectIds.length > 0 ? rule.projectIds.join(', ') : '(core-wide)'}`,
  );
  if (rule.summary) {
    console.log(`  summary: ${rule.summary}`);
  }
  console.log(`  content: ${rule.content.replace(/\s+/g, ' ').trim()}`);
}
