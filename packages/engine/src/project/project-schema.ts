/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const projectPointerSchema = z.object({
  schemaVersion: z.literal(1),
  coreId: idSchema,
  projectId: idSchema,
});

export const projectRecordSchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  name: z.string().min(1),
  createdAt: z.string().min(1),
});

export type ProjectPointer = z.infer<typeof projectPointerSchema>;
export type ProjectRecord = z.infer<typeof projectRecordSchema>;

export const PROJECT_POINTER_PATH = '.umbraloom/project.yaml';

export function projectRecordPath(projectId: string): string {
  return `projects/${projectId}/project.yaml`;
}
