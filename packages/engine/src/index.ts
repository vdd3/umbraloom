/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

export { SystemClock } from './clock';
export type { Clock } from './clock';
export { UuidGenerator } from './id-generator';
export type { IdGenerator } from './id-generator';
export { EngineError } from './errors';
export type { EngineErrorCode } from './errors';
export { ensureValidId, idSchema, isValidId, nextAvailableId, slugify } from './ids';
export { FolderStorageProvider } from './storage/folder-storage-provider';
export type { StorageEntry, StorageEntryType, StorageProvider } from './storage/storage-provider';
export { FolderLockManager } from './locking/folder-lock-manager';
export type { FolderLockManagerOptions } from './locking/folder-lock-manager';
export type { LockManager } from './locking/lock-manager';
export { FileIndexStore } from './index/index-store';
export type { IndexStore } from './index/index-store';
export { coreRegistrationSchema, emptyIndex, indexFileSchema } from './index/index-schema';
export type { CoreRegistration, IndexFile } from './index/index-schema';
export { CoreRegistry } from './core/core-registry';
export type {
  CoreHandle,
  CoreListEntry,
  CoreRegistryOptions,
  InitCoreInput,
} from './core/core-registry';
export { CORE_MANIFEST_FILE, coreManifestSchema, coreTypeSchema } from './core/core-schema';
export type { CoreManifest, CoreType } from './core/core-schema';
export { FileProjectPointerStore } from './project/project-pointer-store';
export type { ProjectPointerLocation, ProjectPointerStore } from './project/project-pointer-store';
export {
  PROJECT_POINTER_PATH,
  projectPointerSchema,
  projectRecordPath,
  projectRecordSchema,
} from './project/project-schema';
export type { ProjectPointer, ProjectRecord } from './project/project-schema';
export { ProjectRegistry } from './project/project-registry';
export type {
  AttachProjectInput,
  ListProjectsOptions,
  ProjectAttachment,
  ProjectList,
  ProjectRegistryOptions,
  ResolvedProject,
} from './project/project-registry';
export { createUmbraloomRuntime } from './runtime';
export type { UmbraloomRuntime, UmbraloomRuntimeOptions } from './runtime';
