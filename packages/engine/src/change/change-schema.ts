/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createHash } from 'node:crypto';
import { z } from 'zod';
import { idSchema } from '../ids';
import { specScopeSchema, type SpecScope } from '../spec/spec-schema';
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
});

export const updateSpecTargetSchema = z.object({
  action: z.literal('update'),
  specId: idSchema,
  baseVersion: z.number().int().positive(),
  content: z.string(),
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

export const changeApprovalSchema = z.object({
  contentHash: z.string().min(1),
  approvedAt: z.string().min(1),
  approvedBy: z.string().min(1),
});

export const changeStatusSchema = z.enum([
  'proposed',
  'approved',
  'applied',
  'verified',
  'archived',
]);

export const changeSchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  deliveryId: idSchema,
  title: z.string().min(1),
  description: z.string().default(''),
  status: changeStatusSchema,
  targets: z.array(changeTargetSchema).min(1),
  tasks: z.array(changeTaskSchema).default([]),
  approval: changeApprovalSchema.nullable().default(null),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  appliedAt: z.string().min(1).nullable().default(null),
  verifiedAt: z.string().min(1).nullable().default(null),
  archivedAt: z.string().min(1).nullable().default(null),
});

export type ChangeTaskStatus = z.infer<typeof changeTaskStatusSchema>;
export type ChangeTask = z.infer<typeof changeTaskSchema>;
export type AddSpecTarget = z.infer<typeof addSpecTargetSchema>;
export type UpdateSpecTarget = z.infer<typeof updateSpecTargetSchema>;
export type ChangeTarget = z.infer<typeof changeTargetSchema>;
export type ChangeDraft = z.infer<typeof changeDraftSchema>;
export type ChangeApproval = z.infer<typeof changeApprovalSchema>;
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

export function changeContentHash(
  change: Pick<Change, 'deliveryId' | 'title' | 'description' | 'targets'>,
): string {
  const targets = change.targets.map((target) =>
    target.action === 'add'
      ? {
          action: 'add' as const,
          specId: target.specId,
          title: target.title,
          kind: target.kind,
          scope: normalizeScope(target.scope),
          content: target.content,
        }
      : {
          action: 'update' as const,
          specId: target.specId,
          baseVersion: target.baseVersion,
          content: target.content,
        },
  );

  const canonical = {
    deliveryId: change.deliveryId,
    title: change.title,
    description: change.description,
    targets,
  };

  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

function normalizeScope(scope: SpecScope): SpecScope {
  return scope.type === 'delivery'
    ? { type: 'delivery', deliveryId: scope.deliveryId }
    : { type: 'project', projectId: scope.projectId };
}
