/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

export type StorageEntryType = 'file' | 'directory';

export interface StorageEntry {
  name: string;
  type: StorageEntryType;
}

export interface StorageProvider {
  read(path: string): Promise<string | null>;
  write(path: string, content: string): Promise<void>;
  append(path: string, content: string): Promise<void>;
  list(path: string): Promise<StorageEntry[]>;
  remove(path: string): Promise<void>;
  ensureDirectory(path: string): Promise<void>;
}
