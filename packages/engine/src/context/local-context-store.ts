/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { EngineError } from '../errors';
import type { LockManager } from '../locking/lock-manager';
import type { StorageProvider } from '../storage/storage-provider';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  LOCAL_CONTEXT_PATH,
  emptyLocalContext,
  localContextSchema,
  type LocalContext,
} from './context-schema';

export interface LocalContextStore {
  read(): Promise<LocalContext>;
  getSelection(
    coreId: string,
    projectId: string | null,
    branch?: string | null,
  ): Promise<string | null>;
  setSelection(
    coreId: string,
    projectId: string | null,
    deliveryId: string,
    branch?: string | null,
  ): Promise<void>;
  clearSelection(coreId: string, projectId: string | null, branch?: string | null): Promise<void>;
  removeDelivery(deliveryId: string): Promise<void>;
}

export class FileLocalContextStore implements LocalContextStore {
  constructor(
    private readonly storage: StorageProvider,
    private readonly locks: LockManager,
    private readonly path: string = LOCAL_CONTEXT_PATH,
  ) {}

  async read(): Promise<LocalContext> {
    const content = await this.storage.read(this.path);
    if (content === null) {
      return emptyLocalContext();
    }

    const context = parseYamlWithSchema(
      content,
      localContextSchema,
      `Local context at ${this.path}`,
      'CONTEXT_INVALID',
    );

    const seen = new Set<string>();
    for (const selection of context.selections) {
      const key = this.keyOf(selection.coreId, selection.projectId, selection.branch);
      if (seen.has(key)) {
        throw new EngineError(
          'CONTEXT_INVALID',
          `Local context contains duplicate selections for Core "${selection.coreId}", project "${selection.projectId ?? '(core root)'}", and branch "${selection.branch ?? '(none)'}".`,
        );
      }
      seen.add(key);
    }

    return context;
  }

  async getSelection(
    coreId: string,
    projectId: string | null,
    branch: string | null = null,
  ): Promise<string | null> {
    const context = await this.read();
    return (
      context.selections.find(
        (selection) =>
          selection.coreId === coreId &&
          selection.projectId === projectId &&
          selection.branch === branch,
      )?.deliveryId ?? null
    );
  }

  async setSelection(
    coreId: string,
    projectId: string | null,
    deliveryId: string,
    branch: string | null = null,
  ): Promise<void> {
    await this.locks.withLock('context', async () => {
      const context = await this.read();
      const rest = context.selections.filter(
        (selection) =>
          !(
            selection.coreId === coreId &&
            selection.projectId === projectId &&
            selection.branch === branch
          ),
      );
      const next: LocalContext = {
        ...context,
        selections: [...rest, { coreId, projectId, branch, deliveryId }],
      };
      await this.write(next);
    });
  }

  async clearSelection(
    coreId: string,
    projectId: string | null,
    branch: string | null = null,
  ): Promise<void> {
    await this.locks.withLock('context', async () => {
      const context = await this.read();
      const selections = context.selections.filter(
        (selection) =>
          !(
            selection.coreId === coreId &&
            selection.projectId === projectId &&
            selection.branch === branch
          ),
      );
      if (selections.length !== context.selections.length) {
        await this.write({ ...context, selections });
      }
    });
  }

  async removeDelivery(deliveryId: string): Promise<void> {
    await this.locks.withLock('context', async () => {
      const context = await this.read();
      const selections = context.selections.filter(
        (selection) => selection.deliveryId !== deliveryId,
      );
      if (selections.length !== context.selections.length) {
        await this.write({ ...context, selections });
      }
    });
  }

  private async write(context: LocalContext): Promise<void> {
    await this.storage.write(this.path, stringifyYaml(context));
  }

  private keyOf(coreId: string, projectId: string | null, branch: string | null): string {
    return `${coreId}\u0000${projectId ?? ''}\u0000${branch ?? ''}`;
  }
}
