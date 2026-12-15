/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { cp, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { EngineError } from '../errors';
import { ensureValidId, isValidId } from '../ids';
import type { LockManager } from '../locking/lock-manager';
import type { StorageProvider } from '../storage/storage-provider';
import { FolderStorageProvider } from '../storage/folder-storage-provider';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  MODULE_MANIFEST_FILE,
  MODULE_STATE_FILE,
  compareModuleVersions,
  ensureValidModuleVersion,
  moduleManifestPath,
  moduleManifestSchema,
  moduleStateSchema,
  type ModuleCapability,
  type ModuleManifest,
  type ModuleState,
  type ModuleStateEntry,
  type ModuleType,
} from './module-schema';
import {
  SEMANTIC_SKILL_FILE,
  assertSemanticSkillName,
  parseSemanticSkillDocument,
} from './semantic-skill';

export interface ModuleStatus {
  id: string;
  enabled: boolean;
  activeVersion: string | null;
  versions: ModuleManifest[];
}

export interface ModuleCapabilityEntry extends ModuleCapability {
  moduleId: string;
  moduleVersion: string;
  moduleType: ModuleType;
}

export interface ModuleStore {
  install(sourcePath: string): Promise<ModuleManifest>;
  list(): Promise<ModuleStatus[]>;
  get(moduleId: string, version?: string): Promise<ModuleManifest>;
  getPackagePath(moduleId: string, version?: string): Promise<string>;
  resolve(moduleVersions: Readonly<Record<string, string>>): Promise<ModuleManifest[]>;
  enable(moduleId: string, version?: string): Promise<ModuleStatus>;
  disable(moduleId: string): Promise<ModuleStatus>;
  remove(moduleId: string, version?: string): Promise<void>;
  capabilities(): Promise<ModuleCapabilityEntry[]>;
}

interface InstalledVersions {
  modules: Map<string, ModuleManifest[]>;
}

export class FolderModuleStore implements ModuleStore {
  private readonly root: string;
  private readonly storage: StorageProvider;

  constructor(
    root: string,
    private readonly locks: LockManager,
  ) {
    this.root = resolve(root);
    this.storage = new FolderStorageProvider(this.root);
  }

  async install(sourcePath: string): Promise<ModuleManifest> {
    const sourceRoot = resolve(sourcePath);
    const sourceStat = await stat(sourceRoot).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        throw new EngineError(
          'MODULE_SOURCE_INVALID',
          `Module source "${sourceRoot}" does not exist.`,
        );
      }
      throw error;
    });
    if (!sourceStat.isDirectory()) {
      throw new EngineError(
        'MODULE_SOURCE_INVALID',
        `Module source "${sourceRoot}" is not a directory.`,
      );
    }

    const manifestContent = await readFile(join(sourceRoot, MODULE_MANIFEST_FILE), 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') {
          throw new EngineError(
            'MODULE_SOURCE_INVALID',
            `Module source "${sourceRoot}" has no ${MODULE_MANIFEST_FILE}.`,
          );
        }
        throw error;
      },
    );
    const manifest = parseYamlWithSchema(
      manifestContent,
      moduleManifestSchema,
      `Module manifest at ${sourceRoot}`,
      'MODULE_INVALID',
    );
    if (manifest.type === 'semantic-skill') {
      await this.validateSemanticSkillSource(sourceRoot, manifest);
    }

    return this.locks.withLock('modules', async () => {
      const destination = this.packagePath(manifest.id, manifest.version);
      if (await this.exists(destination)) {
        throw this.versionConflict(manifest.id, manifest.version);
      }

      await mkdir(dirname(destination), { recursive: true });
      try {
        await cp(sourceRoot, destination, {
          recursive: true,
          force: false,
          errorOnExist: true,
        });
      } catch (error) {
        await rm(destination, { recursive: true, force: true });
        throw new EngineError(
          'MODULE_INSTALL_FAILED',
          `Could not install module "${manifest.id}" version ${manifest.version}.`,
          error instanceof Error ? error.message : undefined,
        );
      }

      const state = await this.readState();
      if (!state.modules.some((entry) => entry.id === manifest.id)) {
        try {
          await this.writeState({
            schemaVersion: 1,
            modules: [
              ...state.modules,
              { id: manifest.id, enabled: true, activeVersion: manifest.version },
            ],
          });
        } catch (error) {
          await rm(destination, { recursive: true, force: true });
          throw error;
        }
      }

      return manifest;
    });
  }

  async list(): Promise<ModuleStatus[]> {
    const installed = await this.loadInstalled();
    const state = await this.readState();
    return this.buildStatuses(installed.modules, state);
  }

  async get(moduleId: string, version?: string): Promise<ModuleManifest> {
    return this.resolveInstalledManifest(moduleId, version);
  }

  async getPackagePath(moduleId: string, version?: string): Promise<string> {
    const manifest = await this.resolveInstalledManifest(moduleId, version);
    return this.packagePath(moduleId, manifest.version);
  }

  async resolve(moduleVersions: Readonly<Record<string, string>>): Promise<ModuleManifest[]> {
    const installed = await this.loadInstalled();
    const entries = Object.entries(moduleVersions).sort(([left], [right]) =>
      left.localeCompare(right),
    );

    return entries.map(([moduleId, version]) => {
      ensureValidId(moduleId, 'Module ID');
      ensureValidModuleVersion(version);
      const versions = installed.modules.get(moduleId);
      if (!versions || versions.length === 0) {
        throw this.moduleNotFound(moduleId);
      }
      return this.findVersion(versions, moduleId, version);
    });
  }

  private async resolveInstalledManifest(
    moduleId: string,
    version?: string,
  ): Promise<ModuleManifest> {
    ensureValidId(moduleId, 'Module ID');
    if (version !== undefined) {
      ensureValidModuleVersion(version);
    }

    const installed = await this.loadInstalled();
    const versions = installed.modules.get(moduleId);
    if (!versions || versions.length === 0) {
      throw this.moduleNotFound(moduleId);
    }

    if (version !== undefined) {
      return this.findVersion(versions, moduleId, version);
    }

    const state = await this.readState();
    const entry = state.modules.find((item) => item.id === moduleId);
    if (entry) {
      return this.findVersion(versions, moduleId, entry.activeVersion);
    }

    return versions[versions.length - 1]!;
  }

  async enable(moduleId: string, version?: string): Promise<ModuleStatus> {
    ensureValidId(moduleId, 'Module ID');
    if (version !== undefined) {
      ensureValidModuleVersion(version);
    }

    return this.locks.withLock('modules', async () => {
      const installed = await this.loadInstalled();
      const versions = installed.modules.get(moduleId);
      if (!versions || versions.length === 0) {
        throw this.moduleNotFound(moduleId);
      }

      const state = await this.readState();
      const entry = state.modules.find((item) => item.id === moduleId);
      const targetVersion = this.selectEnableVersion(versions, moduleId, entry, version);

      if (entry?.enabled === true && entry.activeVersion === targetVersion) {
        return this.moduleStatus(moduleId, versions, entry);
      }

      const updatedEntries = this.replaceStateEntry(state.modules, {
        id: moduleId,
        enabled: true,
        activeVersion: targetVersion,
      });
      await this.writeState({ schemaVersion: 1, modules: updatedEntries });
      return this.moduleStatus(moduleId, versions, {
        id: moduleId,
        enabled: true,
        activeVersion: targetVersion,
      });
    });
  }

  async disable(moduleId: string): Promise<ModuleStatus> {
    ensureValidId(moduleId, 'Module ID');

    return this.locks.withLock('modules', async () => {
      const installed = await this.loadInstalled();
      const versions = installed.modules.get(moduleId);
      if (!versions || versions.length === 0) {
        throw this.moduleNotFound(moduleId);
      }

      const state = await this.readState();
      const entry = state.modules.find((item) => item.id === moduleId);
      if (!entry) {
        return this.moduleStatus(moduleId, versions, null);
      }
      if (!entry.enabled) {
        return this.moduleStatus(moduleId, versions, entry);
      }

      const updatedEntry: ModuleStateEntry = { ...entry, enabled: false };
      await this.writeState({
        schemaVersion: 1,
        modules: this.replaceStateEntry(state.modules, updatedEntry),
      });
      return this.moduleStatus(moduleId, versions, updatedEntry);
    });
  }

  async remove(moduleId: string, version?: string): Promise<void> {
    ensureValidId(moduleId, 'Module ID');
    if (version !== undefined) {
      ensureValidModuleVersion(version);
    }

    await this.locks.withLock('modules', async () => {
      const installed = await this.loadInstalled();
      const versions = installed.modules.get(moduleId);
      if (!versions || versions.length === 0) {
        throw this.moduleNotFound(moduleId);
      }

      const state = await this.readState();
      const entry = state.modules.find((item) => item.id === moduleId);

      if (version === undefined) {
        await rm(join(this.root, moduleId), { recursive: true, force: true });
        if (entry) {
          await this.writeState({
            schemaVersion: 1,
            modules: state.modules.filter((item) => item.id !== moduleId),
          });
        }
        return;
      }

      this.findVersion(versions, moduleId, version);
      const remaining = versions.filter((manifest) => manifest.version !== version);
      if (entry?.activeVersion === version && remaining.length > 0) {
        throw new EngineError(
          'MODULE_VERSION_ACTIVE',
          `Module "${moduleId}" version ${version} is the active version.`,
          `Enable another installed version first, then remove ${version}.`,
        );
      }

      await rm(this.packagePath(moduleId, version), { recursive: true, force: true });

      if (remaining.length === 0) {
        await rm(join(this.root, moduleId), { recursive: true, force: true });
        if (entry) {
          await this.writeState({
            schemaVersion: 1,
            modules: state.modules.filter((item) => item.id !== moduleId),
          });
        }
      }
    });
  }

  async capabilities(): Promise<ModuleCapabilityEntry[]> {
    const statuses = await this.list();
    const entries: ModuleCapabilityEntry[] = [];

    for (const status of statuses) {
      if (!status.enabled || status.activeVersion === null) {
        continue;
      }
      const manifest = status.versions.find((version) => version.version === status.activeVersion);
      if (!manifest) {
        throw this.invalidState(
          `Module "${status.id}" references active version ${status.activeVersion}, which is not installed.`,
        );
      }
      for (const capability of manifest.capabilities) {
        entries.push({
          id: capability.id,
          description: capability.description,
          moduleId: manifest.id,
          moduleVersion: manifest.version,
          moduleType: manifest.type,
        });
      }
    }

    return entries.sort(
      (left, right) =>
        left.id.localeCompare(right.id) ||
        left.moduleId.localeCompare(right.moduleId) ||
        compareModuleVersions(left.moduleVersion, right.moduleVersion),
    );
  }

  private async loadInstalled(): Promise<InstalledVersions> {
    const modules = new Map<string, ModuleManifest[]>();
    const moduleEntries = await this.storage.list('');

    for (const moduleEntry of moduleEntries) {
      if (moduleEntry.type !== 'directory') {
        continue;
      }
      if (!isValidId(moduleEntry.name)) {
        throw new EngineError(
          'MODULE_INVALID',
          `Module directory "${moduleEntry.name}" is not a valid module ID.`,
        );
      }

      const versions: ModuleManifest[] = [];
      const versionEntries = await this.storage.list(moduleEntry.name);
      for (const versionEntry of versionEntries) {
        if (versionEntry.type !== 'directory') {
          continue;
        }
        const manifest = await this.readManifest(moduleEntry.name, versionEntry.name);
        if (!manifest) {
          throw new EngineError(
            'MODULE_INVALID',
            `Installed module "${moduleEntry.name}" version ${versionEntry.name} has no ${MODULE_MANIFEST_FILE}.`,
          );
        }
        if (manifest.id !== moduleEntry.name || manifest.version !== versionEntry.name) {
          throw new EngineError(
            'MODULE_INVALID',
            `Installed module directory "${moduleEntry.name}/${versionEntry.name}" does not match its manifest.`,
          );
        }
        versions.push(manifest);
      }

      if (versions.length > 0) {
        versions.sort((left, right) => compareModuleVersions(left.version, right.version));
        modules.set(moduleEntry.name, versions);
      }
    }

    return { modules };
  }

  private async readManifest(moduleId: string, version: string): Promise<ModuleManifest | null> {
    const content = await this.storage.read(moduleManifestPath(moduleId, version));
    if (content === null) {
      return null;
    }

    return parseYamlWithSchema(
      content,
      moduleManifestSchema,
      `Module "${moduleId}" version ${version}`,
      'MODULE_INVALID',
    );
  }

  private async validateSemanticSkillSource(
    sourceRoot: string,
    manifest: ModuleManifest,
  ): Promise<void> {
    const skillPath = join(sourceRoot, SEMANTIC_SKILL_FILE);
    const content = await readFile(skillPath, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        throw new EngineError(
          'SEMANTIC_SKILL_INVALID',
          `Semantic skill module "${manifest.id}" has no ${SEMANTIC_SKILL_FILE}.`,
          `Add ${SEMANTIC_SKILL_FILE} with YAML frontmatter and Markdown instructions.`,
        );
      }
      throw error;
    });
    const document = parseSemanticSkillDocument(content, skillPath);
    assertSemanticSkillName(document, manifest.id, skillPath);
  }

  private async readState(): Promise<ModuleState> {
    const content = await this.storage.read(MODULE_STATE_FILE);
    if (content === null) {
      return { schemaVersion: 1, modules: [] };
    }

    return parseYamlWithSchema(content, moduleStateSchema, 'Module state', 'MODULE_STATE_INVALID');
  }

  private async writeState(state: ModuleState): Promise<void> {
    const sorted: ModuleState = {
      schemaVersion: 1,
      modules: [...state.modules].sort((left, right) => left.id.localeCompare(right.id)),
    };
    await this.storage.write(MODULE_STATE_FILE, stringifyYaml(sorted));
  }

  private buildStatuses(
    installed: Map<string, ModuleManifest[]>,
    state: ModuleState,
  ): ModuleStatus[] {
    for (const entry of state.modules) {
      const versions = installed.get(entry.id);
      if (!versions || !versions.some((manifest) => manifest.version === entry.activeVersion)) {
        throw this.invalidState(
          `Module state references "${entry.id}" version ${entry.activeVersion}, which is not installed.`,
        );
      }
    }

    const ids = new Set([...installed.keys(), ...state.modules.map((entry) => entry.id)]);
    return [...ids].sort().map((id) => {
      const versions = installed.get(id) ?? [];
      const entry = state.modules.find((item) => item.id === id) ?? null;
      return this.moduleStatus(id, versions, entry);
    });
  }

  private moduleStatus(
    id: string,
    versions: ModuleManifest[],
    entry: ModuleStateEntry | null,
  ): ModuleStatus {
    return {
      id,
      enabled: entry?.enabled ?? false,
      activeVersion: entry?.activeVersion ?? null,
      versions,
    };
  }

  private selectEnableVersion(
    versions: ModuleManifest[],
    moduleId: string,
    entry: ModuleStateEntry | undefined,
    requestedVersion: string | undefined,
  ): string {
    if (requestedVersion !== undefined) {
      this.findVersion(versions, moduleId, requestedVersion);
      return requestedVersion;
    }

    if (entry) {
      if (!versions.some((manifest) => manifest.version === entry.activeVersion)) {
        throw this.invalidState(
          `Module "${moduleId}" references active version ${entry.activeVersion}, which is not installed.`,
        );
      }
      return entry.activeVersion;
    }

    return versions[versions.length - 1]!.version;
  }

  private findVersion(
    versions: ModuleManifest[],
    moduleId: string,
    version: string,
  ): ModuleManifest {
    const manifest = versions.find((item) => item.version === version);
    if (!manifest) {
      throw new EngineError(
        'MODULE_VERSION_NOT_FOUND',
        `Module "${moduleId}" version ${version} is not installed.`,
        'Run `umbraloom module list` to see installed versions.',
      );
    }
    return manifest;
  }

  private replaceStateEntry(
    entries: readonly ModuleStateEntry[],
    entry: ModuleStateEntry,
  ): ModuleStateEntry[] {
    return [...entries.filter((item) => item.id !== entry.id), entry];
  }

  private packagePath(moduleId: string, version: string): string {
    return join(this.root, moduleId, version);
  }

  private async exists(path: string): Promise<boolean> {
    try {
      await stat(path);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return false;
      }
      throw error;
    }
  }

  private moduleNotFound(moduleId: string): EngineError {
    return new EngineError(
      'MODULE_NOT_FOUND',
      `Module "${moduleId}" is not installed.`,
      'Run `umbraloom module list` or install it with `umbraloom module install <path>`.',
    );
  }

  private versionConflict(moduleId: string, version: string): EngineError {
    return new EngineError(
      'MODULE_VERSION_CONFLICT',
      `Module "${moduleId}" version ${version} is already installed.`,
      'Installed versions are immutable; remove the version first or install a different version.',
    );
  }

  private invalidState(message: string): EngineError {
    return new EngineError(
      'MODULE_STATE_INVALID',
      message,
      'Run `umbraloom module list` or repair the local module store state.',
    );
  }
}
