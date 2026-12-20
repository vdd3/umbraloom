/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Command } from 'commander';
import {
  EngineError,
  type CreateSourceInput,
  type Source,
  type SourceScope,
} from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope, resolveSelectedDeliveryId, type CwdScope } from './scope';

interface AddOptions {
  locator: string;
  kind: string;
  provider: string;
  accessHint?: string;
  description?: string;
  metadata?: string;
  delivery?: string;
  project?: string;
  core?: boolean;
  id?: string;
}

interface CaptureOptions {
  file: string;
  title?: string;
  mimeType?: string;
  metadata?: string;
}

interface ListOptions {
  delivery?: string;
  project?: string;
  core?: boolean;
  kind?: string;
  provider?: string;
}

interface ImportOptions {
  delivery?: string;
  project?: string;
  core?: boolean;
  kind: string;
  provider: string;
}

interface WatchOptions extends ImportOptions {
  interval: string;
}

interface ShowOptions {
  version?: string;
  content?: boolean;
}

export class SourceCommand implements CliCommand {
  readonly name = 'source';
  readonly description = 'Manage delivery sources, links, and captured snapshots.';

  attach(program: Command, context: CommandContext): void {
    const source = program.command(this.name).description(this.description);

    source
      .command('add <title>')
      .description('Register a source link or reference.')
      .requiredOption('-l, --locator <value>', 'URL, file path, or resource identifier')
      .option('-k, --kind <kind>', 'Source kind (document, meeting, prototype, ...)', 'document')
      .option('--provider <provider>', 'Source provider (manual, yuque, git, local, ...)', 'manual')
      .option('-a, --access-hint <text>', 'Hint for hosts about how to fetch this source')
      .option('--description <text>', 'Source description')
      .option('-m, --metadata <json>', 'JSON metadata object')
      .option('-d, --delivery <id>', 'Delivery scope (defaults to the selected delivery)')
      .option('-p, --project <id>', 'Project scope')
      .option('-c, --core', 'Core-wide source')
      .option('-i, --id <id>', 'Source ID')
      .action(async (title: string, options: AddOptions) => {
        const cwdScope = await resolveCwdScope(context);
        const scope = await resolveSourceScope(context, cwdScope, options);
        const input: CreateSourceInput = {
          title,
          kind: options.kind,
          provider: options.provider,
          locator: options.locator,
          accessHint: options.accessHint,
          description: options.description,
          metadata: parseMetadata(options.metadata),
          scope,
          id: options.id,
        };
        const created = await context.runtime.sources.create(cwdScope.core, input);
        console.log(
          `Created source "${created.title}" (${created.id}) from ${created.provider} at "${created.locator}".`,
        );
      });

    source
      .command('capture <sourceId>')
      .description('Capture a text snapshot into a source.')
      .requiredOption('-f, --file <path>', 'Text or Markdown file to capture')
      .option('-t, --title <title>', 'Snapshot title')
      .option('--mime-type <type>', 'Snapshot MIME type', 'text/markdown')
      .option('-m, --metadata <json>', 'JSON metadata object')
      .action(async (sourceId: string, options: CaptureOptions) => {
        const cwdScope = await resolveCwdScope(context);
        const filePath = resolve(context.cwd, options.file);
        const content = await readText(filePath);
        const snapshot = await context.runtime.sources.capture(cwdScope.core, sourceId, {
          content,
          title: options.title,
          mimeType: options.mimeType,
          metadata: parseMetadata(options.metadata),
        });
        console.log(
          `Captured snapshot v${snapshot.version} for source "${sourceId}" (${snapshot.contentHash}).`,
        );
      });

    source
      .command('list')
      .description('List sources.')
      .option('-d, --delivery <id>', 'Delivery ID')
      .option('-p, --project <id>', 'Project ID')
      .option('-c, --core', 'Core-wide sources only')
      .option('-k, --kind <kind>', 'Filter by source kind')
      .option('--provider <provider>', 'Filter by source provider')
      .action(async (options: ListOptions) => {
        const cwdScope = await resolveCwdScope(context);
        let sources: Source[];
        if (options.delivery) {
          sources = await context.runtime.sources.list(cwdScope.core, {
            deliveryId: options.delivery,
          });
        } else if (options.project) {
          sources = await context.runtime.sources.list(cwdScope.core, {
            projectId: options.project,
          });
        } else if (options.core) {
          sources = await context.runtime.sources.list(cwdScope.core, { scopeType: 'core' });
        } else {
          const selected = await context.runtime.deliverySelection.current(
            cwdScope.core,
            cwdScope.projectId,
            cwdScope.branch,
          );
          sources = selected
            ? await context.runtime.sources.listForDelivery(cwdScope.core, selected.id)
            : await context.runtime.sources.list(cwdScope.core);
        }

        sources = sources.filter(
          (item) =>
            (options.kind === undefined || item.kind === options.kind) &&
            (options.provider === undefined || item.provider === options.provider),
        );
        if (sources.length === 0) {
          console.log('No sources found.');
          return;
        }
        for (const item of sources) {
          console.log(
            `${item.id}  [${item.provider}/${item.kind}]  ${item.title}  (v${item.currentVersion})  ${formatScope(item.scope)}  ${item.locator}`,
          );
        }
      });

    source
      .command('import <path>')
      .description('Import text files from a local file or directory as sources.')
      .option('-d, --delivery <id>', 'Delivery scope (defaults to the selected delivery)')
      .option('-p, --project <id>', 'Project scope')
      .option('-c, --core', 'Core-wide sources')
      .option('-k, --kind <kind>', 'Source kind', 'document')
      .option('--provider <provider>', 'Source provider', 'local')
      .action(async (path: string, options: ImportOptions) => {
        const cwdScope = await resolveCwdScope(context);
        const scope = await resolveSourceScope(context, cwdScope, options);
        const result = await context.runtime.sourceImport.importPath(cwdScope.core, {
          path: resolve(context.cwd, path),
          scope,
          kind: options.kind,
          provider: options.provider,
        });
        console.log(
          `Imported ${result.files} file(s): ${result.created} created, ${result.updated} updated, ${result.unchanged} unchanged.`,
        );
      });

    source
      .command('watch <path>')
      .description('Poll a local directory or file and capture changed source snapshots.')
      .option('-d, --delivery <id>', 'Delivery scope (defaults to the selected delivery)')
      .option('-p, --project <id>', 'Project scope')
      .option('-c, --core', 'Core-wide sources')
      .option('-k, --kind <kind>', 'Source kind', 'document')
      .option('--provider <provider>', 'Source provider', 'local')
      .option('-i, --interval <seconds>', 'Polling interval in seconds', '2')
      .action(async (path: string, options: WatchOptions) => {
        const cwdScope = await resolveCwdScope(context);
        const scope = await resolveSourceScope(context, cwdScope, options);
        const target = resolve(context.cwd, path);
        const interval = parseInterval(options.interval);
        const importOnce = async (): Promise<void> => {
          const result = await context.runtime.sourceImport.importPath(cwdScope.core, {
            path: target,
            scope,
            kind: options.kind,
            provider: options.provider,
          });
          if (result.created > 0 || result.updated > 0) {
            console.log(
              `Imported ${result.files} file(s): ${result.created} created, ${result.updated} updated.`,
            );
          }
        };
        await importOnce();
        console.log(`Watching ${target} every ${interval}ms. Press Ctrl+C to stop.`);
        let running = false;
        setInterval(() => {
          if (running) {
            return;
          }
          running = true;
          importOnce()
            .catch((error: unknown) => {
              console.error(error instanceof Error ? error.message : String(error));
            })
            .finally(() => {
              running = false;
            });
        }, interval);
        await new Promise<void>(() => {});
      });

    source
      .command('show <sourceId>')
      .description('Show source metadata and captured snapshots.')
      .option('-v, --version <number>', 'Snapshot version to display')
      .option('-c, --content', 'Print the snapshot content')
      .action(async (sourceId: string, options: ShowOptions) => {
        const cwdScope = await resolveCwdScope(context);
        const item = await context.runtime.sources.get(cwdScope.core, sourceId);
        console.log(`Source: ${item.id}`);
        console.log(`Title: ${item.title}`);
        console.log(`Kind: ${item.kind}`);
        console.log(`Provider: ${item.provider}`);
        console.log(`Locator: ${item.locator}`);
        console.log(`Access hint: ${item.accessHint || '(none)'}`);
        console.log(`Scope: ${formatScope(item.scope)}`);
        console.log(`Description: ${item.description || '(none)'}`);
        console.log(`Current snapshot: v${item.currentVersion}`);
        console.log(`Metadata: ${JSON.stringify(item.metadata)}`);
        console.log(`Created: ${item.createdAt}`);
        console.log(`Updated: ${item.updatedAt}`);

        const snapshots = await context.runtime.sources.listSnapshots(cwdScope.core, sourceId);
        if (snapshots.length > 0) {
          console.log('Snapshots:');
          for (const snapshot of snapshots) {
            console.log(
              `  v${snapshot.version}  ${snapshot.capturedAt}  ${snapshot.contentHash}  ${snapshot.mimeType}`,
            );
          }
        }
        if (options.version !== undefined) {
          const version = parseVersion(options.version);
          const snapshot = await context.runtime.sources.getSnapshot(
            cwdScope.core,
            sourceId,
            version,
          );
          if (snapshot) {
            console.log(`Snapshot v${snapshot.version}:`);
            if (options.content) {
              console.log(snapshot.content);
            } else {
              console.log('  (pass --content to print the snapshot)');
            }
          }
        } else if (options.content && item.currentVersion > 0) {
          const snapshot = await context.runtime.sources.getSnapshot(cwdScope.core, sourceId);
          if (snapshot) {
            console.log(`Snapshot v${snapshot.version}:`);
            console.log(snapshot.content);
          }
        }
      });
  }
}

async function resolveSourceScope(
  context: CommandContext,
  cwdScope: CwdScope,
  options: Pick<AddOptions, 'delivery' | 'project' | 'core'>,
): Promise<SourceScope> {
  if (options.core) {
    if (options.delivery !== undefined || options.project !== undefined) {
      throw new EngineError(
        'INVALID_INPUT',
        'Use only one of --core, --delivery, or --project to choose a source scope.',
      );
    }
    return { type: 'core' };
  }
  if (options.project !== undefined) {
    if (options.delivery !== undefined) {
      throw new EngineError(
        'INVALID_INPUT',
        'Use only one of --delivery or --project to choose a source scope.',
      );
    }
    return { type: 'project', projectId: options.project };
  }
  const deliveryId = await resolveSelectedDeliveryId(context, cwdScope, options.delivery);
  return { type: 'delivery', deliveryId };
}

function parseMetadata(value: string | undefined): Record<string, unknown> | undefined {
  if (value === undefined) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new EngineError('INVALID_INPUT', 'Metadata must be a valid JSON object.');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new EngineError('INVALID_INPUT', 'Metadata must be a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

function parseInterval(value: string): number {
  const seconds = Number(value);
  if (!Number.isInteger(seconds) || seconds < 1) {
    throw new EngineError('INVALID_INPUT', 'Polling interval must be a positive integer.');
  }
  return seconds * 1000;
}

function parseVersion(value: string): number {
  const version = Number(value);
  if (!Number.isInteger(version) || version < 1) {
    throw new EngineError('INVALID_INPUT', 'Snapshot version must be a positive integer.');
  }
  return version;
}

async function readText(filePath: string): Promise<string> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new EngineError('INVALID_INPUT', `Snapshot file "${filePath}" was not found.`);
    }
    throw error;
  }
}

function formatScope(scope: SourceScope): string {
  if (scope.type === 'core') {
    return 'core';
  }
  return scope.type === 'delivery' ? `delivery:${scope.deliveryId}` : `project:${scope.projectId}`;
}
