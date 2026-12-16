/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const sourceScopeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('core') }),
  z.object({ type: z.literal('delivery'), deliveryId: idSchema }),
  z.object({ type: z.literal('project'), projectId: idSchema }),
]);

export const sourceSchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  title: z.string().min(1),
  description: z.string().default(''),
  kind: z.string().min(1),
  provider: z.string().min(1),
  locator: z.string().min(1),
  accessHint: z.string().default(''),
  scope: sourceScopeSchema,
  metadata: z.record(z.string(), z.unknown()).default({}),
  currentVersion: z.number().int().nonnegative().default(0),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const sourceSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  sourceId: idSchema,
  version: z.number().int().positive(),
  title: z.string().min(1),
  content: z.string(),
  contentHash: z.string().min(1),
  mimeType: z.string().min(1).default('text/markdown'),
  capturedAt: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export type SourceScope = z.infer<typeof sourceScopeSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type SourceSnapshot = z.infer<typeof sourceSnapshotSchema>;

export interface CreateSourceInput {
  title: string;
  description?: string | undefined;
  kind: string;
  provider: string;
  locator: string;
  accessHint?: string | undefined;
  scope: SourceScope;
  metadata?: Record<string, unknown> | undefined;
  id?: string | undefined;
}

export interface CaptureSourceInput {
  content: string;
  title?: string | undefined;
  mimeType?: string | undefined;
  metadata?: Record<string, unknown> | undefined;
}

export function sourcePath(sourceId: string): string {
  return `sources/${sourceId}/source.yaml`;
}

export function sourceSnapshotPath(sourceId: string, version: number): string {
  return `sources/${sourceId}/v${String(version).padStart(4, '0')}.yaml`;
}
