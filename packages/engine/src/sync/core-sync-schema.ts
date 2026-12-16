/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const coreSyncTransportKindSchema = z.enum(['folder', 'git']);
export type CoreSyncTransportKind = z.infer<typeof coreSyncTransportKindSchema>;

export const coreSyncOriginSchema = z.object({
  transport: coreSyncTransportKindSchema,
  location: z.string().min(1),
});
export type CoreSyncOrigin = z.infer<typeof coreSyncOriginSchema>;

export const coreSyncModeSchema = z.enum(['both', 'pull', 'push']);
export type CoreSyncMode = z.infer<typeof coreSyncModeSchema>;

export const coreSyncPendingConflictSchema = z.object({
  syncId: z.string().min(1),
  createdAt: z.string().min(1),
  mode: coreSyncModeSchema.default('both'),
  conflictPaths: z.array(z.string().min(1)),
  localHashes: z.record(z.string(), z.string()),
  remoteHashes: z.record(z.string(), z.string()),
});
export type CoreSyncPendingConflict = z.infer<typeof coreSyncPendingConflictSchema>;

export const coreSyncStateSchema = z.object({
  schemaVersion: z.literal(1),
  coreId: idSchema,
  origin: coreSyncOriginSchema,
  lastSyncedAt: z.string().min(1),
  base: z.record(z.string(), z.string()),
  pendingConflict: coreSyncPendingConflictSchema.nullable().default(null),
});
export type CoreSyncState = z.infer<typeof coreSyncStateSchema>;

export const coreSyncConflictWorkspaceSchema = z.object({
  schemaVersion: z.literal(1),
  coreId: idSchema,
  syncId: z.string().min(1),
  createdAt: z.string().min(1),
  origin: coreSyncOriginSchema,
  conflicts: z.array(
    z.object({
      path: z.string().min(1),
      baseExists: z.boolean(),
      localExists: z.boolean(),
      remoteExists: z.boolean(),
    }),
  ),
});
export type CoreSyncConflictWorkspace = z.infer<typeof coreSyncConflictWorkspaceSchema>;

export function detectCoreSyncTransportKind(remote: string): CoreSyncTransportKind {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(remote) ||
    remote.startsWith('git@') ||
    remote.endsWith('.git')
    ? 'git'
    : 'folder';
}
