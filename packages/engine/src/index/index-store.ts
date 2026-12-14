/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { StorageProvider } from '../storage/storage-provider';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import { indexFileSchema, type IndexFile } from './index-schema';

export interface IndexStore {
  read(): Promise<IndexFile | null>;
  write(index: IndexFile): Promise<void>;
}

export class FileIndexStore implements IndexStore {
  constructor(
    private readonly storage: StorageProvider,
    private readonly path = 'index.yaml',
  ) {}

  async read(): Promise<IndexFile | null> {
    const content = await this.storage.read(this.path);
    if (content === null) {
      return null;
    }

    return parseYamlWithSchema(content, indexFileSchema, 'The local index file', 'INDEX_INVALID');
  }

  async write(index: IndexFile): Promise<void> {
    await this.storage.write(this.path, stringifyYaml(index));
  }
}
