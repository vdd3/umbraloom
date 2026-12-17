/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';
import { specBasisInputSchema, specScopeSchema } from '../spec/spec-schema';
import { parseYamlWithSchema } from '../yaml';

export const changeTaskStatusSchema = z.enum(['todo', 'doing', 'done']);

export const changeTaskSchema = z.object({
  id: idSchema,
  title: z.string().min(1),
  projectId: idSchema.nullable().default(null),
  status: changeTaskStatusSchema.default('todo'),
  specIds: z.array(idSchema).default([]),
  evidence: z.array(z.string().min(1)).default([]),
});

export const addSpecTargetSchema = z.object({
  action: z.literal('add'),
  specId: idSchema,
  title: z.string().min(1),
  kind: z.string().min(1).default('requirement'),
  scope: specScopeSchema,
  content: z.string(),
  basis: z.array(specBasisInputSchema).optional(),
});

export const updateSpecTargetSchema = z.object({
  action: z.literal('update'),
  specId: idSchema,
  baseVersion: z.number().int().positive(),
  content: z.string(),
  basis: z.array(specBasisInputSchema).optional(),
});

export const changeTargetSchema = z.discriminatedUnion('action', [
  addSpecTargetSchema,
  updateSpecTargetSchema,
]);

export const changeDraftSchema = z.object({
  title: z.string().min(1),
  description: z.string().default(''),
  targets: z.array(changeTargetSchema).min(1),
  tasks: z.array(changeTaskSchema).default([]),
});

export const changeRevisionSchema = z
  .object({
    title: z.string().min(1).optional(),
    description: z.string().optional(),
    targets: z.array(changeTargetSchema).min(1).optional(),
    tasks: z.array(changeTaskSchema).optional(),
  })
  .refine(
    (revision) =>
      revision.title !== undefined ||
      revision.description !== undefined ||
      revision.targets !== undefined ||
      revision.tasks !== undefined,
    { message: 'A change revision must include at least one field.' },
  );

export const changeStatusSchema = z.enum(['proposed', 'applied', 'verified', 'merged']);

export const changeSchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  deliveryId: idSchema,
  title: z.string().min(1),
  description: z.string().default(''),
  status: changeStatusSchema,
  targets: z.array(changeTargetSchema).min(1),
  tasks: z.array(changeTaskSchema).default([]),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  appliedAt: z.string().min(1).nullable().default(null),
  verifiedAt: z.string().min(1).nullable().default(null),
  mergedAt: z.string().min(1).nullable().default(null),
});

export type ChangeTaskStatus = z.infer<typeof changeTaskStatusSchema>;
export type ChangeTask = z.infer<typeof changeTaskSchema>;
export type AddSpecTarget = z.infer<typeof addSpecTargetSchema>;
export type UpdateSpecTarget = z.infer<typeof updateSpecTargetSchema>;
export type ChangeTarget = z.infer<typeof changeTargetSchema>;
export type ChangeDraft = z.infer<typeof changeDraftSchema>;
export type ChangeRevision = z.infer<typeof changeRevisionSchema>;
export type ChangeStatus = z.infer<typeof changeStatusSchema>;
export type Change = z.infer<typeof changeSchema>;

export interface CreateChangeInput {
  deliveryId: string;
  draft: ChangeDraft;
  id?: string | undefined;
}

export function changePath(changeId: string): string {
  return `changes/${changeId}/change.yaml`;
}

export function parseChangeDraft(content: string, source: string): ChangeDraft {
  return parseYamlWithSchema(content, changeDraftSchema, source, 'CHANGE_INVALID');
}

export function parseChangeRevision(content: string, source: string): ChangeRevision {
  return parseYamlWithSchema(content, changeRevisionSchema, source, 'CHANGE_INVALID');
}
