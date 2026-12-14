/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolve } from 'node:path';
import type { Clock } from '../clock';
import { EngineError } from '../errors';
import { ensureValidId, slugify } from '../ids';
import { emptyIndex, type CoreRegistration, type IndexFile } from '../index/index-schema';
import type { IndexStore } from '../index/index-store';
import type { LockManager } from '../locking/lock-manager';
import type { StorageProvider } from '../storage/storage-provider';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  CORE_MANIFEST_FILE,
  coreManifestSchema,
  type CoreManifest,
  type CoreType,
} from './core-schema';

export interface CoreRegistryOptions {
  indexStore: IndexStore;
  indexLock: LockManager;
  clock: Clock;
  createStorage: (location: string) => StorageProvider;
  createLockManager: (location: string) => LockManager;
}

export interface InitCoreInput {
  name: string;
  type: CoreType;
  id?: string | undefined;
  location: string;
}

export interface CoreHandle {
  manifest: CoreManifest;
  registration: CoreRegistration;
  storage: StorageProvider;
  locks: LockManager;
}

export interface CoreListEntry {
  registration: CoreRegistration;
  manifest: CoreManifest | null;
  isDefault: boolean;
  error: string | null;
}

export class CoreRegistry {
  constructor(private readonly options: CoreRegistryOptions) {}

  async initCore(input: InitCoreInput): Promise<CoreHandle> {
    const name = input.name.trim();
    if (!name) {
      throw new EngineError('INVALID_INPUT', 'Core name must not be empty.');
    }

    const location = resolve(input.location);
    const id = input.id ? ensureValidId(input.id, 'Core ID') : slugify(name, input.type);

    return this.options.indexLock.withLock('index', async () => {
      const index = await this.loadIndex();
      if (index.cores.some((registration) => registration.id === id)) {
        throw new EngineError(
          'CORE_ID_CONFLICT',
          `Core ID "${id}" is already registered.`,
          'Use a different --name or --id.',
        );
      }

      if (index.cores.some((registration) => resolve(registration.location) === location)) {
        throw new EngineError(
          'CORE_LOCATION_CONFLICT',
          `A Core is already registered at ${location}.`,
          'Choose a different location or use the existing Core.',
        );
      }

      const storage = this.options.createStorage(location);
      const locks = this.options.createLockManager(location);

      return locks.withLock('core-init', async () => {
        if ((await storage.read(CORE_MANIFEST_FILE)) !== null) {
          throw new EngineError(
            'CORE_ALREADY_EXISTS',
            `A Core already exists at ${location}.`,
            `Run \`umbraloom core join "${location}"\` to register it.`,
          );
        }

        const manifest: CoreManifest = {
          schemaVersion: 1,
          id,
          name,
          type: input.type,
          createdAt: this.options.clock.now().toISOString(),
        };

        await storage.write(CORE_MANIFEST_FILE, stringifyYaml(manifest));
        await storage.ensureDirectory('projects');

        const registration: CoreRegistration = {
          id,
          backend: 'folder',
          location,
        };
        const updated: IndexFile = {
          ...index,
          defaultCoreId: index.defaultCoreId ?? id,
          cores: [...index.cores, registration],
        };

        await this.options.indexStore.write(updated);

        return { manifest, registration, storage, locks };
      });
    });
  }

  async joinCore(location: string): Promise<CoreHandle> {
    const absoluteLocation = resolve(location);
    const { manifest, storage } = await this.readCoreAt(absoluteLocation);

    return this.options.indexLock.withLock('index', async () => {
      const index = await this.loadIndex();
      const existing = index.cores.find((registration) => registration.id === manifest.id);

      if (existing) {
        if (resolve(existing.location) !== absoluteLocation) {
          throw new EngineError(
            'CORE_ID_CONFLICT',
            `Core ID "${manifest.id}" is already registered from ${existing.location}.`,
            'Remove the stale registration or use the existing Core.',
          );
        }

        let updated = index;
        if (index.defaultCoreId === null) {
          updated = { ...index, defaultCoreId: manifest.id };
          await this.options.indexStore.write(updated);
        }

        return this.createHandle(existing, manifest, storage);
      }

      const sharedLocation = index.cores.find(
        (registration) => resolve(registration.location) === absoluteLocation,
      );
      if (sharedLocation) {
        throw new EngineError(
          'CORE_LOCATION_CONFLICT',
          `A different Core is already registered at ${absoluteLocation}.`,
          'Use the registered Core or remove its index entry first.',
        );
      }

      const registration: CoreRegistration = {
        id: manifest.id,
        backend: 'folder',
        location: absoluteLocation,
      };
      const updated: IndexFile = {
        ...index,
        defaultCoreId: index.defaultCoreId ?? manifest.id,
        cores: [...index.cores, registration],
      };
      await this.options.indexStore.write(updated);

      return this.createHandle(registration, manifest, storage);
    });
  }

  async useCore(ref: string): Promise<CoreHandle> {
    return this.options.indexLock.withLock('index', async () => {
      const index = await this.loadIndex();
      const registration = await this.findRegistration(index, ref);
      const { manifest, storage } = await this.readCoreAt(registration.location);

      if (manifest.id !== registration.id) {
        throw this.idMismatch(registration, manifest);
      }

      await this.options.indexStore.write({ ...index, defaultCoreId: registration.id });
      return this.createHandle(registration, manifest, storage);
    });
  }

  async resolveCore(ref?: string | undefined): Promise<CoreHandle> {
    const index = await this.loadIndex();

    if (ref === undefined) {
      if (index.defaultCoreId === null) {
        throw new EngineError(
          'NO_DEFAULT_CORE',
          'No default Core is set.',
          'Run `umbraloom init` or `umbraloom core use <core>`.',
        );
      }

      const registration = index.cores.find((entry) => entry.id === index.defaultCoreId);
      if (!registration) {
        throw new EngineError(
          'CORE_NOT_FOUND',
          `The default Core "${index.defaultCoreId}" is not registered in the local index.`,
          'Run `umbraloom core join <location>` or choose another Core with `umbraloom core use <core>`.',
        );
      }

      return this.resolveRegistration(registration);
    }

    const registration = await this.findRegistration(index, ref);
    return this.resolveRegistration(registration);
  }

  async resolveCoreById(id: string): Promise<CoreHandle> {
    const index = await this.loadIndex();
    const registration = index.cores.find((entry) => entry.id === id);
    if (!registration) {
      throw new EngineError(
        'CORE_NOT_FOUND',
        `Core "${id}" is not registered in the local index.`,
        'If the index was lost or incomplete, run `umbraloom core join <location>` to register the Core again.',
      );
    }

    return this.resolveRegistration(registration);
  }

  async listCores(): Promise<CoreListEntry[]> {
    const index = await this.loadIndex();
    const entries: CoreListEntry[] = [];

    for (const registration of index.cores) {
      const isDefault = registration.id === index.defaultCoreId;

      try {
        const { manifest } = await this.readCoreAt(registration.location);
        if (manifest.id !== registration.id) {
          entries.push({
            registration,
            manifest: null,
            isDefault,
            error: `Core ID mismatch: expected "${registration.id}", found "${manifest.id}".`,
          });
          continue;
        }
        entries.push({ registration, manifest, isDefault, error: null });
      } catch (error) {
        if (error instanceof EngineError) {
          entries.push({ registration, manifest: null, isDefault, error: error.message });
          continue;
        }
        throw error;
      }
    }

    return entries;
  }

  private async loadIndex(): Promise<IndexFile> {
    return (await this.options.indexStore.read()) ?? emptyIndex();
  }

  private async findRegistration(index: IndexFile, ref: string): Promise<CoreRegistration> {
    const byId = index.cores.find((registration) => registration.id === ref);
    if (byId) {
      return byId;
    }

    const matches: CoreRegistration[] = [];
    for (const registration of index.cores) {
      try {
        const { manifest } = await this.readCoreAt(registration.location);
        if (manifest.name === ref) {
          matches.push(registration);
        }
      } catch (error) {
        if (!(error instanceof EngineError)) {
          throw error;
        }
      }
    }

    if (matches.length === 1) {
      return matches[0]!;
    }
    if (matches.length > 1) {
      throw new EngineError(
        'CORE_NAME_AMBIGUOUS',
        `Multiple Cores are named "${ref}".`,
        'Use the Core ID instead.',
      );
    }

    throw new EngineError(
      'CORE_NOT_FOUND',
      `Core "${ref}" was not found in the local index.`,
      'Run `umbraloom core join <location>` to register a Core, or `umbraloom init` to create one.',
    );
  }

  private async resolveRegistration(registration: CoreRegistration): Promise<CoreHandle> {
    const { manifest, storage } = await this.readCoreAt(registration.location);
    if (manifest.id !== registration.id) {
      throw this.idMismatch(registration, manifest);
    }

    return this.createHandle(registration, manifest, storage);
  }

  private async readCoreAt(location: string): Promise<CoreManifestResult> {
    const absoluteLocation = resolve(location);
    const storage = this.options.createStorage(absoluteLocation);
    const content = await storage.read(CORE_MANIFEST_FILE);

    if (content === null) {
      throw new EngineError(
        'CORE_UNAVAILABLE',
        `No Core was found at ${absoluteLocation}.`,
        'Check the location, or register the Core again with `umbraloom core join <location>`.',
      );
    }

    const manifest = parseYamlWithSchema(
      content,
      coreManifestSchema,
      `Core manifest at ${absoluteLocation}`,
      'CORE_INVALID',
    );

    return { manifest, storage };
  }

  private createHandle(
    registration: CoreRegistration,
    manifest: CoreManifest,
    storage: StorageProvider,
  ): CoreHandle {
    return {
      manifest,
      registration,
      storage,
      locks: this.options.createLockManager(resolve(registration.location)),
    };
  }

  private idMismatch(registration: CoreRegistration, manifest: CoreManifest): EngineError {
    return new EngineError(
      'CORE_ID_MISMATCH',
      `The Core at ${registration.location} declares ID "${manifest.id}", but the local index expects "${registration.id}".`,
      'Run `umbraloom core join <location>` to register the correct Core.',
    );
  }
}

interface CoreManifestResult {
  manifest: CoreManifest;
  storage: StorageProvider;
}
