/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const evidenceSchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  deliveryId: idSchema,
  changeId: idSchema.nullable().default(null),
  kind: z.string().min(1),
  summary: z.string().min(1),
  command: z.string().default(''),
  url: z.string().default(''),
  metadata: z.record(z.string(), z.unknown()).default({}),
  createdAt: z.string().min(1),
});

export type Evidence = z.infer<typeof evidenceSchema>;

export interface AddEvidenceInput {
  deliveryId: string;
  changeId?: string | null | undefined;
  kind?: string | undefined;
  summary: string;
  command?: string | undefined;
  url?: string | undefined;
  metadata?: Record<string, unknown> | undefined;
}

export function evidencePath(evidenceId: string): string {
  return `evidence/${evidenceId}.yaml`;
}
