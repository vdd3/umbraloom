/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { dirname, resolve } from 'node:path';
import { FolderStorageProvider } from '../storage/folder-storage-provider';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import { PROJECT_POINTER_PATH, projectPointerSchema, type ProjectPointer } from './project-schema';

export interface ProjectPointerLocation {
  projectPath: string;
  pointer: ProjectPointer;
}

export interface ProjectPointerStore {
  find(startPath: string): Promise<ProjectPointerLocation | null>;
  read(projectPath: string): Promise<ProjectPointer | null>;
  write(projectPath: string, pointer: ProjectPointer): Promise<void>;
  remove(projectPath: string): Promise<void>;
}

export class FileProjectPointerStore implements ProjectPointerStore {
  async find(startPath: string): Promise<ProjectPointerLocation | null> {
    let current = resolve(startPath);

    while (true) {
      const pointer = await this.read(current);
      if (pointer) {
        return { projectPath: current, pointer };
      }

      const parent = dirname(current);
      if (parent === current) {
        return null;
      }
      current = parent;
    }
  }

  async read(projectPath: string): Promise<ProjectPointer | null> {
    const storage = new FolderStorageProvider(projectPath);
    const content = await storage.read(PROJECT_POINTER_PATH);

    if (content === null) {
      return null;
    }

    return parseYamlWithSchema(
      content,
      projectPointerSchema,
      `Project pointer in ${resolve(projectPath)}`,
      'PROJECT_POINTER_INVALID',
    );
  }

  async write(projectPath: string, pointer: ProjectPointer): Promise<void> {
    const storage = new FolderStorageProvider(projectPath);
    await storage.write(PROJECT_POINTER_PATH, stringifyYaml(pointer));
  }

  async remove(projectPath: string): Promise<void> {
    const storage = new FolderStorageProvider(projectPath);
    await storage.remove(PROJECT_POINTER_PATH);
  }
}
