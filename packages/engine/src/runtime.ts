/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { join, resolve } from 'node:path';
import type { Clock } from './clock';
import { BusinessLogicService } from './business/business-service';
import { ChangeService } from './change/change-service';
import { FileLocalContextStore, type LocalContextStore } from './context/local-context-store';
import { DeliverySelectionService } from './context/delivery-selection';
import { CoreRegistry } from './core/core-registry';
import { DeliveryLifecycleService } from './delivery/delivery-lifecycle-service';
import { DeliveryRegistry } from './delivery/delivery-registry';
import { EvidenceStore } from './evidence/evidence-store';
import { EventLog } from './events/event-log';
import { UuidGenerator, type IdGenerator } from './id-generator';
import { FileIndexStore } from './index/index-store';
import { KnowledgeStore } from './knowledge/knowledge-store';
import { FolderLockManager, type FolderLockManagerOptions } from './locking/folder-lock-manager';
import type { LockManager } from './locking/lock-manager';
import { FolderModuleStore, type ModuleStore } from './module/module-store';
import { FileProjectPointerStore } from './project/project-pointer-store';
import { ProjectRegistry } from './project/project-registry';
import { RecallService } from './recall/recall-service';
import { SourceImportService } from './source/source-import-service';
import { SourceService } from './source/source-service';
import { SpecGraphService } from './spec/spec-graph-service';
import { SpecStore } from './spec/spec-store';
import { StageTemplateService } from './stage/stage-template-service';
import { TaskService } from './task/task-service';
import { FolderStorageProvider } from './storage/folder-storage-provider';
import { CoreSyncService } from './sync/core-sync-service';
import { TraceStore } from './traces/trace-store';

export interface UmbraloomRuntimeOptions {
  home: string;
  clock: Clock;
  ids?: IdGenerator | undefined;
  lockOptions?: FolderLockManagerOptions | undefined;
}

export interface UmbraloomRuntime {
  readonly home: string;
  readonly coreRegistry: CoreRegistry;
  readonly projectRegistry: ProjectRegistry;
  readonly deliveries: DeliveryRegistry;
  readonly specs: SpecStore;
  readonly specGraph: SpecGraphService;
  readonly changes: ChangeService;
  readonly stages: StageTemplateService;
  readonly sources: SourceService;
  readonly sourceImport: SourceImportService;
  readonly tasks: TaskService;
  readonly evidence: EvidenceStore;
  readonly recall: RecallService;
  readonly deliveryLifecycle: DeliveryLifecycleService;
  readonly events: EventLog;
  readonly traces: TraceStore;
  readonly knowledge: KnowledgeStore;
  readonly businessLogic: BusinessLogicService;
  readonly localContext: LocalContextStore;
  readonly deliverySelection: DeliverySelectionService;
  readonly moduleStore: ModuleStore;
  readonly coreSync: CoreSyncService;
}

export function createUmbraloomRuntime(options: UmbraloomRuntimeOptions): UmbraloomRuntime {
  const home = resolve(options.home);
  const homeStorage = new FolderStorageProvider(home);
  const indexStore = new FileIndexStore(homeStorage);
  const lockOptions = options.lockOptions ?? {};
  const createLockManager = (root: string): LockManager => new FolderLockManager(root, lockOptions);
  const homeLocks = createLockManager(home);
  const ids = options.ids ?? new UuidGenerator();

  const coreRegistry = new CoreRegistry({
    indexStore,
    indexLock: homeLocks,
    clock: options.clock,
    createStorage: (location) => new FolderStorageProvider(location),
    createLockManager,
  });

  const projectRegistry = new ProjectRegistry({
    cores: coreRegistry,
    pointers: new FileProjectPointerStore(),
    clock: options.clock,
  });

  const events = new EventLog(ids, options.clock);
  const traces = new TraceStore(ids, options.clock);
  const deliveries = new DeliveryRegistry({
    clock: options.clock,
    events,
  });
  const specs = new SpecStore(options.clock);
  const sources = new SourceService({
    deliveries,
    events,
    traces,
    clock: options.clock,
  });
  const knowledge = new KnowledgeStore(ids, options.clock, events);
  const businessLogic = new BusinessLogicService({ clock: options.clock, events, knowledge });
  const specGraph = new SpecGraphService({
    specs,
    sources,
    knowledge,
    deliveries,
  });
  const changes = new ChangeService({
    deliveries,
    specs,
    specGraph,
    events,
    traces,
    clock: options.clock,
  });
  const stages = new StageTemplateService({
    deliveries,
    events,
  });
  const tasks = new TaskService({
    deliveries,
    events,
    clock: options.clock,
  });
  const sourceImport = new SourceImportService(sources);
  const deliveryLifecycle = new DeliveryLifecycleService({
    deliveries,
    stages,
    specs,
    changes,
    tasks,
    events,
    clock: options.clock,
  });
  const evidence = new EvidenceStore({
    deliveries,
    changes,
    events,
    ids,
    clock: options.clock,
  });
  const recall = new RecallService({
    deliveries,
    specs,
    sources,
    knowledge,
  });
  const localContext = new FileLocalContextStore(homeStorage, homeLocks);
  const deliverySelection = new DeliverySelectionService(deliveries, localContext);
  const moduleStore = new FolderModuleStore(join(home, 'modules'), homeLocks);
  const coreSync = new CoreSyncService({
    coreRegistry,
    home,
    locks: homeLocks,
    clock: options.clock,
    ids,
  });

  return {
    home,
    coreRegistry,
    projectRegistry,
    deliveries,
    specs,
    specGraph,
    changes,
    stages,
    sources,
    sourceImport,
    tasks,
    evidence,
    recall,
    deliveryLifecycle,
    events,
    traces,
    knowledge,
    businessLogic,
    localContext,
    deliverySelection,
    moduleStore,
    coreSync,
  };
}
