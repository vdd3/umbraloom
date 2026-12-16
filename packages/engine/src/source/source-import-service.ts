/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import type { CoreHandle } from '../core/core-registry';
import { EngineError } from '../errors';
import type { Source } from './source-schema';
import { sourceContentHash, type SourceService, type ListSourcesFilter } from './source-service';
import type { SourceScope, SourceSnapshot } from './source-schema';

export interface ImportSourcesInput {
  path: string;
  scope: SourceScope;
  kind?: string | undefined;
  provider?: string | undefined;
  extensions?: readonly string[] | undefined;
}

export interface ImportedSource {
  source: Source;
  action: 'created' | 'updated' | 'unchanged';
  snapshot: SourceSnapshot | null;
}

export interface ImportSourcesResult {
  files: number;
  created: number;
  updated: number;
  unchanged: number;
  imports: ImportedSource[];
}

const DEFAULT_EXTENSIONS = ['.md', '.markdown', '.txt', '.yaml', '.yml', '.json', '.csv'];
const SKIPPED_DIRECTORIES = new Set(['.git', 'node_modules', '.umbraloom']);

export class SourceImportService {
  constructor(private readonly sources: SourceService) {}

  async importPath(core: CoreHandle, input: ImportSourcesInput): Promise<ImportSourcesResult> {
    const root = resolve(input.path);
    const extensionSet = new Set(
      (input.extensions ?? DEFAULT_EXTENSIONS).map((ext) => ext.toLowerCase()),
    );
    const files = await this.collectFiles(root, extensionSet);
    const provider = input.provider ?? 'local';
    const kind = input.kind ?? 'document';
    const scope = input.scope;
    const imports: ImportedSource[] = [];

    for (const filePath of files) {
      const content = await readFile(filePath, 'utf8');
      const existing = await this.findExisting(core, filePath, provider, scope);
      if (!existing) {
        const source = await this.sources.create(core, {
          title: basename(filePath),
          description: `Imported from ${filePath}`,
          kind,
          provider,
          locator: filePath,
          scope,
          metadata: { filePath },
        });
        const snapshot = await this.sources.capture(core, source.id, {
          content,
          mimeType: inferMimeType(filePath),
        });
        imports.push({
          source: await this.sources.get(core, source.id),
          action: 'created',
          snapshot,
        });
        continue;
      }

      const latest =
        existing.currentVersion > 0
          ? await this.sources.getSnapshot(core, existing.id, existing.currentVersion)
          : null;
      if (latest?.contentHash === sourceContentHash(content)) {
        imports.push({ source: existing, action: 'unchanged', snapshot: latest });
        continue;
      }

      const snapshot = await this.sources.capture(core, existing.id, {
        content,
        mimeType: inferMimeType(filePath),
      });
      imports.push({
        source: await this.sources.get(core, existing.id),
        action: 'updated',
        snapshot,
      });
    }

    return {
      files: files.length,
      created: imports.filter((item) => item.action === 'created').length,
      updated: imports.filter((item) => item.action === 'updated').length,
      unchanged: imports.filter((item) => item.action === 'unchanged').length,
      imports,
    };
  }

  private async collectFiles(root: string, extensions: Set<string>): Promise<string[]> {
    const info = await stat(root).catch(() => null);
    if (!info) {
      throw new EngineError('SOURCE_INVALID', `Import path "${root}" does not exist.`);
    }
    if (info.isFile()) {
      return [root];
    }
    if (!info.isDirectory()) {
      throw new EngineError('SOURCE_INVALID', `Import path "${root}" is not a file or directory.`);
    }

    const files: string[] = [];
    await this.walk(root, extensions, files);
    return files.sort();
  }

  private async walk(dir: string, extensions: Set<string>, files: string[]): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.isDirectory()) {
        continue;
      }
      if (entry.isDirectory()) {
        if (SKIPPED_DIRECTORIES.has(entry.name)) {
          continue;
        }
        await this.walk(resolve(dir, entry.name), extensions, files);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      const fullPath = resolve(dir, entry.name);
      if (extensions.has(extname(entry.name).toLowerCase())) {
        files.push(fullPath);
      }
    }
  }

  private async findExisting(
    core: CoreHandle,
    locator: string,
    provider: string,
    scope: SourceScope,
  ): Promise<Source | null> {
    const filter: ListSourcesFilter = {
      provider,
      scopeType: scope.type,
    };
    if (scope.type === 'delivery') {
      filter.deliveryId = scope.deliveryId;
    } else if (scope.type === 'project') {
      filter.projectId = scope.projectId;
    }
    const sources = await this.sources.list(core, filter);
    return sources.find((source) => source.locator === locator) ?? null;
  }
}

function inferMimeType(filePath: string): string {
  switch (extname(filePath).toLowerCase()) {
    case '.json':
      return 'application/json';
    case '.yaml':
    case '.yml':
      return 'application/yaml';
    case '.csv':
      return 'text/csv';
    case '.txt':
      return 'text/plain';
    default:
      return 'text/markdown';
  }
}
