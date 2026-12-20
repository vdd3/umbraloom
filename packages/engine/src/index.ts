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
export { EVENT_LOG_PATH, EventLog } from './events/event-log';
export type { EventFilter } from './events/event-log';
export { domainEventSchema } from './events/event-schema';
export type { AppendEventInput, DomainEvent } from './events/event-schema';
export { TRACE_LOG_PATH, TraceStore } from './traces/trace-store';
export type { TraceFilter } from './traces/trace-store';
export { traceEntityKindSchema, traceEntitySchema, traceLinkSchema } from './traces/trace-schema';
export type { AppendTraceLinkInput, TraceEntity, TraceLink } from './traces/trace-schema';
export { KnowledgeStore } from './knowledge/knowledge-store';
export type { KnowledgeFilter } from './knowledge/knowledge-store';
export { knowledgeEntrySchema, knowledgeStatusSchema } from './knowledge/knowledge-schema';
export type {
  AddKnowledgeInput,
  KnowledgeEntry,
  KnowledgeStatus,
} from './knowledge/knowledge-schema';
export { EvidenceStore } from './evidence/evidence-store';
export type { EvidenceFilter, EvidenceStoreOptions } from './evidence/evidence-store';
export { evidencePath, evidenceSchema } from './evidence/evidence-schema';
export type { AddEvidenceInput, Evidence } from './evidence/evidence-schema';
export { RecallService } from './recall/recall-service';
export type {
  RecallHit,
  RecallHitType,
  RecallOptions,
  RecallResult,
  RecallServiceOptions,
} from './recall/recall-service';
export { DeliveryRegistry } from './delivery/delivery-registry';
export type { DeliveryRegistryOptions, ListDeliveriesFilter } from './delivery/delivery-registry';
export { DeliveryLifecycleService } from './delivery/delivery-lifecycle-service';
export type {
  AddProjectResult,
  DeliveryLifecycleServiceOptions,
} from './delivery/delivery-lifecycle-service';
export { deliveryPath, deliverySchema, deliveryStatusSchema } from './delivery/delivery-schema';
export type { CreateDeliveryInput, Delivery, DeliveryStatus } from './delivery/delivery-schema';
export { SpecGraphService } from './spec/spec-graph-service';
export type {
  SpecBasisStatus,
  SpecFreshness,
  SpecGraphServiceOptions,
  SpecImpactEntry,
  SpecImpactReport,
  SpecScopeFilter,
} from './spec/spec-graph-service';
export { SpecStore } from './spec/spec-store';
export type { ListSpecsFilter } from './spec/spec-store';
export {
  specBasisInputSchema,
  specBasisReferenceSchema,
  specBasisTypeSchema,
  specKindSchema,
  specMetaPath,
  specMetaSchema,
  specScopeSchema,
  specVersionPath,
  specVersionSchema,
} from './spec/spec-schema';
export type {
  CreateSpecVersionInput,
  SpecBasisInput,
  SpecBasisReference,
  SpecBasisType,
  SpecDocument,
  SpecMeta,
  SpecScope,
  SpecVersion,
  UpdateSpecVersionInput,
} from './spec/spec-schema';
export { ChangeService } from './change/change-service';
export type { ChangeServiceOptions, ListChangesFilter } from './change/change-service';
export { diagnoseChangePlan } from './change/change-diagnostics';
export type { ChangePlanDiagnostics } from './change/change-diagnostics';
export {
  addSpecTargetSchema,
  changeDraftSchema,
  changePath,
  changeRevisionSchema,
  changeSchema,
  changeStatusSchema,
  changeTargetSchema,
  changeTaskSchema,
  changeTaskStatusSchema,
  parseChangeDraft,
  parseChangeRevision,
  updateSpecTargetSchema,
} from './change/change-schema';
export type {
  AddSpecTarget,
  Change,
  ChangeDraft,
  ChangeRevision,
  ChangeStatus,
  ChangeTarget,
  ChangeTask,
  ChangeTaskStatus,
  CreateChangeInput,
  UpdateSpecTarget,
} from './change/change-schema';
export {
  DEFAULT_STAGE_PLAN,
  defaultStageTemplate,
  stageDefinitionSchema,
  stagePlanSchema,
  stageSpecKindModeSchema,
  stageTemplatePath,
  stageTemplateSchema,
} from './stage/stage-schema';
export type {
  StageDefinition,
  StagePlan,
  StageSpecKindMode,
  StageTemplate,
} from './stage/stage-schema';
export { parseStagePlan } from './stage/stage-schema';
export { StageTemplateService } from './stage/stage-template-service';
export type { StageTemplateServiceOptions } from './stage/stage-template-service';
export { SourceService, sourceContentHash } from './source/source-service';
export type { ListSourcesFilter, SourceServiceOptions } from './source/source-service';
export { SourceImportService } from './source/source-import-service';
export type {
  ImportSourcesInput,
  ImportSourcesResult,
  ImportedSource,
} from './source/source-import-service';
export {
  sourcePath,
  sourceSchema,
  sourceScopeSchema,
  sourceSnapshotPath,
  sourceSnapshotSchema,
} from './source/source-schema';
export type {
  CaptureSourceInput,
  CreateSourceInput,
  Source,
  SourceScope,
  SourceSnapshot,
} from './source/source-schema';
export { TaskService } from './task/task-service';
export type { ListTasksFilter, TaskServiceOptions } from './task/task-service';
export { taskPath, taskSchema, taskStatusSchema } from './task/task-schema';
export type { CreateTaskInput, Task, TaskStatus } from './task/task-schema';
export { FileLocalContextStore } from './context/local-context-store';
export type { LocalContextStore } from './context/local-context-store';
export { DeliverySelectionService } from './context/delivery-selection';
export {
  LOCAL_CONTEXT_PATH,
  deliverySelectionSchema,
  emptyLocalContext,
  localContextSchema,
} from './context/context-schema';
export type { DeliverySelection, LocalContext } from './context/context-schema';
export {
  MODULE_MANIFEST_FILE,
  MODULE_STATE_FILE,
  capabilityIdSchema,
  compareModuleVersions,
  ensureValidModuleVersion,
  isValidCapabilityId,
  isValidModuleVersion,
  moduleCapabilitySchema,
  moduleManifestPath,
  moduleManifestSchema,
  moduleStateEntrySchema,
  moduleStateSchema,
  moduleTypeSchema,
  moduleVersionSchema,
} from './module/module-schema';
export type {
  ModuleCapability,
  ModuleManifest,
  ModuleState,
  ModuleStateEntry,
  ModuleType,
} from './module/module-schema';
export { FolderModuleStore } from './module/module-store';
export type { ModuleCapabilityEntry, ModuleStatus, ModuleStore } from './module/module-store';
export {
  assertSkillName,
  isValidSkillName,
  parseSkillDocument,
  skillFrontmatterSchema,
  skillNameSchema,
} from './skill-document';
export type { SkillDocument, SkillFrontmatter } from './skill-document';
export { CoreSyncService } from './sync/core-sync-service';
export type {
  CloneCoreInput,
  CloneCoreResult,
  CoreSyncConflictsResult,
  CoreSyncResult,
  CoreSyncServiceOptions,
  CoreSyncStatus,
  CoreSyncSyncedResult,
} from './sync/core-sync-service';
export {
  coreSyncConflictWorkspaceSchema,
  coreSyncModeSchema,
  coreSyncOriginSchema,
  coreSyncPendingConflictSchema,
  coreSyncStateSchema,
  coreSyncTransportKindSchema,
  detectCoreSyncTransportKind,
} from './sync/core-sync-schema';
export type {
  CoreSyncConflictWorkspace,
  CoreSyncMode,
  CoreSyncOrigin,
  CoreSyncPendingConflict,
  CoreSyncState,
  CoreSyncTransportKind,
} from './sync/core-sync-schema';
export { BusinessLogicService } from './business/business-service';
export type { BusinessLogicServiceOptions } from './business/business-service';
export {
  BUSINESS_LOGIC_DIRECTORY,
  businessLogicDeltaSchema,
  businessLogicOperationSchema,
  businessLogicVersionPath,
  businessLogicVersionSchema,
  businessRuleKindSchema,
  businessRuleSchema,
} from './business/business-schema';
export type {
  BusinessLogicDelta,
  BusinessLogicOperation,
  BusinessLogicVersion,
  BusinessRule,
  BusinessRuleKind,
} from './business/business-schema';
export { createUmbraloomRuntime } from './runtime';
export type { UmbraloomRuntime, UmbraloomRuntimeOptions } from './runtime';
export { parseJsonWithSchema, parseYamlWithSchema, stringifyYaml } from './yaml';
