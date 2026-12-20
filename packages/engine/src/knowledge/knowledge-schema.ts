/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const knowledgeStatusSchema = z.enum(['candidate', 'confirmed', 'superseded']);

export const knowledgeEntrySchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  kind: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
  status: knowledgeStatusSchema,
  deliveryId: idSchema.nullable(),
  businessRuleId: z.string().min(1).nullable().default(null),
  sourceEventIds: z.array(z.string().min(1)),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type KnowledgeEntry = z.infer<typeof knowledgeEntrySchema>;
export type KnowledgeStatus = z.infer<typeof knowledgeStatusSchema>;

export interface AddKnowledgeInput {
  kind: string;
  title: string;
  content: string;
  status?: KnowledgeStatus | undefined;
  deliveryId?: string | undefined;
  businessRuleId?: string | undefined;
  sourceEventIds?: readonly string[] | undefined;
}
