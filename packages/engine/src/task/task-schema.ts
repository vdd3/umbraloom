/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';
import { specKindSchema } from '../spec/spec-schema';
import { stageSpecKindModeSchema } from '../stage/stage-schema';

export const taskStatusSchema = z.enum(['open', 'done', 'cancelled']);

export const taskSchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  deliveryId: idSchema,
  projectId: idSchema.nullable().default(null),
  title: z.string().min(1),
  description: z.string().default(''),
  kind: z.string().min(1),
  stageId: idSchema.nullable().default(null),
  specKinds: z.array(specKindSchema).default([]),
  specKindMode: stageSpecKindModeSchema.default('all'),
  status: taskStatusSchema,
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  completedAt: z.string().min(1).nullable().default(null),
});

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type Task = z.infer<typeof taskSchema>;

export interface CreateTaskInput {
  deliveryId: string;
  projectId?: string | null | undefined;
  title: string;
  description?: string | undefined;
  kind: string;
  stageId?: string | null | undefined;
  specKinds?: readonly string[] | undefined;
  specKindMode?: 'all' | 'any' | undefined;
  id?: string | undefined;
}

export function taskPath(taskId: string): string {
  return `tasks/${taskId}/task.yaml`;
}
