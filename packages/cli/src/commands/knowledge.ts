/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Command } from 'commander';
import { EngineError, type KnowledgeStatus } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope } from './scope';

interface AddOptions {
  file?: string;
  content?: string;
  kind: string;
  status: string;
  delivery?: string;
  core?: boolean;
}

interface ListOptions {
  status?: string;
  delivery?: string;
  kind?: string;
}

export class KnowledgeCommand implements CliCommand {
  readonly name = 'knowledge';
  readonly description = 'Manage durable requirement knowledge.';

  attach(program: Command, context: CommandContext): void {
    const knowledge = program.command(this.name).description(this.description);

    knowledge
      .command('add <title>')
      .description('Add a knowledge entry from inline text or a file.')
      .option('-f, --file <path>', 'Read content from a text file')
      .option('--content <text>', 'Inline knowledge content')
      .option('-k, --kind <kind>', 'Knowledge kind', 'note')
      .option('-s, --status <status>', 'Status: candidate, confirmed, superseded', 'candidate')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .option('-c, --core', 'Core-wide knowledge instead of delivery-scoped')
      .action(async (title: string, options: AddOptions) => {
        const scope = await resolveCwdScope(context);
        if (options.file !== undefined && options.content !== undefined) {
          throw new EngineError('INVALID_INPUT', 'Use either --file or --content, not both.');
        }
        if (options.file === undefined && options.content === undefined) {
          throw new EngineError(
            'INVALID_INPUT',
            'Provide knowledge content with --file or --content.',
          );
        }
        if (options.core && options.delivery !== undefined) {
          throw new EngineError('INVALID_INPUT', 'Use either --core or --delivery, not both.');
        }

        let deliveryId: string | undefined;
        if (!options.core) {
          deliveryId =
            options.delivery ??
            (
              await context.runtime.deliverySelection.current(
                scope.core,
                scope.projectId,
                scope.branch,
              )
            )?.id;
        }

        const content =
          options.content ?? (await readTextFile(resolve(context.cwd, options.file!)));
        const entry = await context.runtime.knowledge.add(scope.core, {
          title,
          content,
          kind: options.kind,
          status: parseStatus(options.status),
          deliveryId,
        });
        console.log(
          `Added knowledge "${entry.id}" (${entry.title}) with status "${entry.status}".`,
        );
      });

    knowledge
      .command('list')
      .description('List knowledge entries.')
      .option('-s, --status <status>', 'Filter by status')
      .option('-d, --delivery <id>', 'Filter by delivery ID')
      .option('-k, --kind <kind>', 'Filter by kind')
      .action(async (options: ListOptions) => {
        const scope = await resolveCwdScope(context);
        const entries = await context.runtime.knowledge.list(scope.core, {
          status: parseStatus(options.status),
          deliveryId: options.delivery,
          kind: options.kind,
        });
        if (entries.length === 0) {
          console.log('No knowledge found.');
          return;
        }
        for (const entry of entries) {
          const delivery = entry.deliveryId ? `  delivery: ${entry.deliveryId}` : '  core';
          console.log(`${entry.id}  [${entry.status}]  [${entry.kind}]  ${entry.title}${delivery}`);
        }
      });

    knowledge
      .command('show <knowledgeId>')
      .description('Show a knowledge entry.')
      .action(async (knowledgeId: string) => {
        const scope = await resolveCwdScope(context);
        const entry = await context.runtime.knowledge.get(scope.core, knowledgeId);
        console.log(`Knowledge: ${entry.id}`);
        console.log(`Title: ${entry.title}`);
        console.log(`Kind: ${entry.kind}`);
        console.log(`Status: ${entry.status}`);
        console.log(`Delivery: ${entry.deliveryId ?? '(core)'}`);
        if (entry.businessRuleId) {
          console.log(`Business rule: ${entry.businessRuleId}`);
        }
        console.log(`Created: ${entry.createdAt}`);
        console.log(`Updated: ${entry.updatedAt}`);
        if (entry.sourceEventIds.length > 0) {
          console.log(`Source events: ${entry.sourceEventIds.join(', ')}`);
        }
        console.log('Content:');
        console.log(entry.content);
      });

    knowledge
      .command('confirm <knowledgeId>')
      .description('Mark a knowledge entry as confirmed.')
      .action(async (knowledgeId: string) => {
        const scope = await resolveCwdScope(context);
        const entry = await context.runtime.knowledge.setStatus(
          scope.core,
          knowledgeId,
          'confirmed',
        );
        console.log(`Confirmed knowledge "${entry.id}" (${entry.title}).`);
      });

    knowledge
      .command('supersede <knowledgeId>')
      .description('Mark a knowledge entry as superseded.')
      .action(async (knowledgeId: string) => {
        const scope = await resolveCwdScope(context);
        const entry = await context.runtime.knowledge.setStatus(
          scope.core,
          knowledgeId,
          'superseded',
        );
        console.log(`Superseded knowledge "${entry.id}" (${entry.title}).`);
      });
  }
}

function parseStatus(value: string | undefined): KnowledgeStatus | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === 'candidate' || value === 'confirmed' || value === 'superseded') {
    return value;
  }
  throw new EngineError(
    'INVALID_INPUT',
    `Unknown knowledge status "${value}".`,
    'Use "candidate", "confirmed", or "superseded".',
  );
}

async function readTextFile(filePath: string): Promise<string> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new EngineError('INVALID_INPUT', `Knowledge file "${filePath}" was not found.`);
    }
    throw error;
  }
}
