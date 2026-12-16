/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { EngineError } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope } from './scope';

interface RecallOptions {
  all?: boolean;
  candidates?: boolean;
  limit: string;
}

export class RecallCommand implements CliCommand {
  readonly name = 'recall';
  readonly description = 'Search archived deliveries, specs, sources, and knowledge.';

  attach(program: Command, context: CommandContext): void {
    program
      .command(`${this.name} <query>`)
      .description(this.description)
      .option('-a, --all', 'Include active deliveries')
      .option('-c, --candidates', 'Include candidate knowledge entries')
      .option('-l, --limit <count>', 'Maximum number of hits', '20')
      .action(async (query: string, options: RecallOptions) => {
        const scope = await resolveCwdScope(context);
        const result = await context.runtime.recall.recall(scope.core, query, {
          includeActive: options.all === true,
          includeCandidates: options.candidates === true,
          limit: parseLimit(options.limit),
        });

        if (result.hits.length === 0) {
          console.log('No memory matched.');
          return;
        }
        console.log(`Found ${result.hits.length} memory hit(s) for "${result.query}":`);
        for (const hit of result.hits) {
          const delivery = hit.deliveryId ? `  delivery: ${hit.deliveryId}` : '';
          console.log(
            `[${hit.type}] ${hit.id}  ${hit.title}  (${hit.detail}; score ${hit.score})${delivery}`,
          );
          if (hit.summary) {
            console.log(`  ${hit.summary}`);
          }
        }
      });
  }
}

function parseLimit(value: string): number {
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1) {
    throw new EngineError('INVALID_INPUT', 'Recall limit must be a positive integer.');
  }
  return limit;
}
