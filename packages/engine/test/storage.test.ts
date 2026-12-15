/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createTempDirectory, type TempDirectory } from '@umbraloom/test-kit';
import { FolderStorageProvider } from '../src';

const directories: TempDirectory[] = [];

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

async function createTemp(): Promise<TempDirectory> {
  const directory = await createTempDirectory();
  directories.push(directory);
  return directory;
}

describe('FolderStorageProvider', () => {
  it('writes, reads, overwrites, lists, and removes files', async () => {
    const directory = await createTemp();
    const storage = new FolderStorageProvider(directory.path);

    expect(await storage.read('missing.txt')).toBeNull();

    await storage.write('nested/note.txt', 'first');
    expect(await storage.read('nested/note.txt')).toBe('first');

    await storage.write('nested/note.txt', 'second');
    expect(await storage.read('nested/note.txt')).toBe('second');

    await storage.append('append/log.txt', 'one\n');
    await storage.append('append/log.txt', 'two\n');
    expect(await storage.read('append/log.txt')).toBe('one\ntwo\n');

    await storage.write('projects/project-a/project.yaml', 'name: project-a');
    expect(await storage.list('projects')).toEqual([{ name: 'project-a', type: 'directory' }]);

    await storage.ensureDirectory('empty');
    expect(await storage.list('empty')).toEqual([]);

    await storage.remove(join('nested'));
    expect(await storage.read('nested/note.txt')).toBeNull();
  });
});
