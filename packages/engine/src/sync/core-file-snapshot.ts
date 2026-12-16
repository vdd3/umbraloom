/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { EngineError } from '../errors';

export type CoreFileSnapshot = ReadonlyMap<string, string>;

export interface CoreFileChanges {
  put: ReadonlyMap<string, string>;
  delete: readonly string[];
}

const EXCLUDED_DIRECTORIES = new Set(['.git', '.locks']);

export async function readCoreSnapshot(root: string): Promise<CoreFileSnapshot> {
  const absoluteRoot = resolve(root);
  const files = new Map<string, string>();
  await walk(absoluteRoot, absoluteRoot, files);
  return new Map([...files.entries()].sort(([left], [right]) => left.localeCompare(right)));
}

export function hashCoreSnapshot(snapshot: CoreFileSnapshot): Record<string, string> {
  const hashes: Record<string, string> = {};
  for (const path of [...snapshot.keys()].sort()) {
    hashes[path] = contentHash(snapshot.get(path)!);
  }
  return hashes;
}

export function contentHash(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

export function snapshotChanges(
  current: CoreFileSnapshot,
  target: CoreFileSnapshot,
): CoreFileChanges {
  const put = new Map<string, string>();
  const deletePaths: string[] = [];
  for (const [path, content] of target) {
    if (current.get(path) !== content) {
      put.set(path, content);
    }
  }
  for (const path of current.keys()) {
    if (!target.has(path)) {
      deletePaths.push(path);
    }
  }
  return {
    put,
    delete: deletePaths.sort(),
  };
}

export async function applyCoreChanges(root: string, changes: CoreFileChanges): Promise<void> {
  const absoluteRoot = resolve(root);
  for (const path of changes.delete) {
    await rm(resolveCorePath(absoluteRoot, path), { force: true });
  }
  for (const [path, content] of changes.put) {
    const target = resolveCorePath(absoluteRoot, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
  }
}

export function resolveCorePath(root: string, path: string): string {
  if (
    !path ||
    isAbsolute(path) ||
    path.includes('\\') ||
    path.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')
  ) {
    throw new EngineError('CORE_SYNC_INVALID', `Invalid Core file path "${path}".`);
  }
  const target = resolve(root, ...path.split('/'));
  const relativePath = relative(resolve(root), target);
  if (relativePath.startsWith('..') || isAbsolute(relativePath)) {
    throw new EngineError('CORE_SYNC_INVALID', `Core file path "${path}" escapes the Core root.`);
  }
  return target;
}

async function walk(root: string, directory: string, files: Map<string, string>): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRECTORIES.has(entry.name)) {
        continue;
      }
      await walk(root, fullPath, files);
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    const path = relative(root, fullPath).split(sep).join('/');
    files.set(path, await readFile(fullPath, 'utf8'));
  }
}
