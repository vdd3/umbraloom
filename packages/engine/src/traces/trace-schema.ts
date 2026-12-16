/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';

export const traceEntityKindSchema = z.enum([
  'delivery',
  'project',
  'spec',
  'change',
  'task',
  'requirement',
  'source',
]);

export const traceEntitySchema = z.object({
  kind: traceEntityKindSchema,
  id: z.string().min(1),
});

export const traceLinkSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  from: traceEntitySchema,
  relation: z.string().min(1),
  to: traceEntitySchema,
  createdAt: z.string().min(1),
});

export type TraceEntity = z.infer<typeof traceEntitySchema>;
export type TraceLink = z.infer<typeof traceLinkSchema>;

export interface AppendTraceLinkInput {
  from: TraceEntity;
  relation: string;
  to: TraceEntity;
}
