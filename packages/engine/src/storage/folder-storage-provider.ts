/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { StorageEntry, StorageProvider } from './storage-provider';

export class FolderStorageProvider implements StorageProvider {
  private readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
  }

  private pathFor(relativePath: string): string {
    return resolve(this.root, relativePath);
  }

  async read(relativePath: string): Promise<string | null> {
    try {
      return await readFile(this.pathFor(relativePath), 'utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        return null;
      }
      throw error;
    }
  }

  async write(relativePath: string, content: string): Promise<void> {
    const target = this.pathFor(relativePath);
    const directory = dirname(target);
    const temporary = join(directory, `.${randomUUID()}.tmp`);

    await mkdir(directory, { recursive: true });
    try {
      await writeFile(temporary, content, 'utf8');
      await rename(temporary, target);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
  }

  async append(relativePath: string, content: string): Promise<void> {
    const target = this.pathFor(relativePath);
    await mkdir(dirname(target), { recursive: true });
    await appendFile(target, content, 'utf8');
  }

  async list(relativePath: string): Promise<StorageEntry[]> {
    try {
      const entries = await readdir(this.pathFor(relativePath), { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() || entry.isDirectory())
        .map((entry): StorageEntry => ({
          name: entry.name,
          type: entry.isDirectory() ? 'directory' : 'file',
        }))
        .sort((left, right) => left.name.localeCompare(right.name));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw error;
    }
  }

  async remove(relativePath: string): Promise<void> {
    await rm(this.pathFor(relativePath), { recursive: true, force: true });
  }

  async ensureDirectory(relativePath: string): Promise<void> {
    await mkdir(this.pathFor(relativePath), { recursive: true });
  }
}
