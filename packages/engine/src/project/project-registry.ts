/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { stat } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import type { Clock } from '../clock';
import type { CoreHandle, CoreRegistry } from '../core/core-registry';
import { EngineError } from '../errors';
import { ensureValidId, nextAvailableId, slugify } from '../ids';
import type { ProjectPointerStore, ProjectPointerLocation } from './project-pointer-store';
import {
  projectRecordPath,
  projectRecordSchema,
  type ProjectPointer,
  type ProjectRecord,
} from './project-schema';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';

export interface ProjectRegistryOptions {
  cores: CoreRegistry;
  pointers: ProjectPointerStore;
  clock: Clock;
}

export interface AttachProjectInput {
  projectPath: string;
  coreRef?: string | undefined;
  name?: string | undefined;
  id?: string | undefined;
}

export interface ListProjectsOptions {
  projectPath?: string | undefined;
  coreRef?: string | undefined;
}

export interface ProjectAttachment {
  core: CoreHandle;
  project: ProjectRecord;
  pointer: ProjectPointer;
  projectPath: string;
}

export interface ResolvedProject {
  core: CoreHandle;
  project: ProjectRecord;
  pointer: ProjectPointer;
  projectPath: string;
}

export interface ProjectList {
  core: CoreHandle;
  projects: ProjectRecord[];
}

export class ProjectRegistry {
  constructor(private readonly options: ProjectRegistryOptions) {}

  async attachProject(input: AttachProjectInput): Promise<ProjectAttachment> {
    const projectPath = resolve(input.projectPath);
    const projectStat = await stat(projectPath).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        throw new EngineError('INVALID_INPUT', `Project path "${projectPath}" does not exist.`);
      }
      throw error;
    });
    if (!projectStat.isDirectory()) {
      throw new EngineError('INVALID_INPUT', `Project path "${projectPath}" is not a directory.`);
    }

    const existingPointer = await this.options.pointers.find(projectPath);
    if (existingPointer) {
      throw new EngineError(
        'PROJECT_ALREADY_ATTACHED',
        `Project "${existingPointer.projectPath}" is already attached to Core "${existingPointer.pointer.coreId}".`,
        'Detach it first with `umbraloom project remove`.',
      );
    }

    const core = input.coreRef
      ? await this.options.cores.resolveCore(input.coreRef)
      : await this.options.cores.resolveCore();
    const name = input.name?.trim() || basename(projectPath) || 'project';
    const explicitId = input.id ? ensureValidId(input.id, 'Project ID') : null;

    return core.locks.withLock('projects', async () => {
      const usedIds = new Set((await core.storage.list('projects')).map((entry) => entry.name));
      let projectId: string;

      if (explicitId) {
        if (usedIds.has(explicitId)) {
          throw new EngineError(
            'PROJECT_ID_CONFLICT',
            `Project ID "${explicitId}" already exists in Core "${core.manifest.id}".`,
            'Use a different --id.',
          );
        }
        projectId = explicitId;
      } else {
        projectId = nextAvailableId(slugify(name, 'project'), usedIds);
      }

      const project: ProjectRecord = {
        schemaVersion: 1,
        id: projectId,
        name,
        createdAt: this.options.clock.now().toISOString(),
      };
      const pointer: ProjectPointer = {
        schemaVersion: 1,
        coreId: core.manifest.id,
        projectId,
      };

      await core.storage.write(projectRecordPath(projectId), stringifyYaml(project));

      try {
        await this.options.pointers.write(projectPath, pointer);
      } catch (error) {
        await core.storage.remove(`projects/${projectId}`);
        throw error;
      }

      return { core, project, pointer, projectPath };
    });
  }

  async detachProject(startPath: string): Promise<ProjectPointerLocation> {
    const absolutePath = resolve(startPath);
    const location = await this.options.pointers.find(absolutePath);
    if (!location) {
      throw new EngineError(
        'PROJECT_NOT_ATTACHED',
        `No project pointer was found at or above "${absolutePath}".`,
        'Run `umbraloom project add` in the project first.',
      );
    }

    await this.options.pointers.remove(location.projectPath);
    return location;
  }

  async getProjectPointer(startPath: string): Promise<ProjectPointerLocation | null> {
    return this.options.pointers.find(resolve(startPath));
  }

  async resolveProject(startPath: string): Promise<ResolvedProject> {
    const location = await this.getProjectPointer(startPath);
    if (!location) {
      throw new EngineError(
        'PROJECT_NOT_ATTACHED',
        `No project pointer was found at or above "${resolve(startPath)}".`,
        'Run `umbraloom project add` in the project first.',
      );
    }

    const core = await this.options.cores.resolveCoreById(location.pointer.coreId);
    const project = await this.readProjectRecord(core, location.pointer.projectId);
    if (!project) {
      throw new EngineError(
        'PROJECT_REGISTRATION_MISSING',
        `Project "${location.pointer.projectId}" is not registered in Core "${core.manifest.id}".`,
        `Check ${projectRecordPath(location.pointer.projectId)} in the Core.`,
      );
    }

    if (project.id !== location.pointer.projectId) {
      throw new EngineError(
        'PROJECT_INVALID',
        `Project record in Core "${core.manifest.id}" does not match project ID "${location.pointer.projectId}".`,
      );
    }

    return {
      core,
      project,
      pointer: location.pointer,
      projectPath: location.projectPath,
    };
  }

  async listProjects(options: ListProjectsOptions = {}): Promise<ProjectList> {
    let core: CoreHandle;

    if (options.coreRef) {
      core = await this.options.cores.resolveCore(options.coreRef);
    } else if (options.projectPath) {
      const pointer = await this.getProjectPointer(options.projectPath);
      core = pointer
        ? await this.options.cores.resolveCoreById(pointer.pointer.coreId)
        : await this.options.cores.resolveCore();
    } else {
      core = await this.options.cores.resolveCore();
    }

    return {
      core,
      projects: await this.listProjectRecords(core),
    };
  }

  private async readProjectRecord(
    core: CoreHandle,
    projectId: string,
  ): Promise<ProjectRecord | null> {
    const content = await core.storage.read(projectRecordPath(projectId));
    if (content === null) {
      return null;
    }

    return parseYamlWithSchema(
      content,
      projectRecordSchema,
      `Project manifest for "${projectId}"`,
      'PROJECT_INVALID',
    );
  }

  private async listProjectRecords(core: CoreHandle): Promise<ProjectRecord[]> {
    const entries = await core.storage.list('projects');
    const projects: ProjectRecord[] = [];

    for (const entry of entries) {
      if (entry.type !== 'directory') {
        continue;
      }

      const project = await this.readProjectRecord(core, entry.name);
      if (!project) {
        continue;
      }
      if (project.id !== entry.name) {
        throw new EngineError(
          'PROJECT_INVALID',
          `Project record in "${entry.name}" declares a different ID "${project.id}".`,
        );
      }
      projects.push(project);
    }

    return projects.sort((left, right) => left.name.localeCompare(right.name));
  }
}
