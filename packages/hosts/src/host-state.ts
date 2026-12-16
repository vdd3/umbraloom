/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema, moduleVersionSchema } from '@umbraloom/engine';

export const HOST_STATE_DIRECTORY = '.umbraloom/hosts';

export const hostCommandDirectorySchema = z.object({
  kind: z.literal('commands'),
  path: z.string().min(1),
});

export const hostSemanticSkillDirectorySchema = z.object({
  kind: z.literal('semantic-skill'),
  path: z.string().min(1),
  moduleId: idSchema,
  moduleVersion: moduleVersionSchema,
});

export const hostBuiltinSkillDirectorySchema = z.object({
  kind: z.literal('builtin-skill'),
  path: z.string().min(1),
});

export const hostStateDirectorySchema = z.discriminatedUnion('kind', [
  hostCommandDirectorySchema,
  hostBuiltinSkillDirectorySchema,
  hostSemanticSkillDirectorySchema,
]);

export type HostStateDirectory = z.infer<typeof hostStateDirectorySchema>;

export const hostStateSchema = z.object({
  schemaVersion: z.literal(1),
  host: idSchema,
  directories: z.array(hostStateDirectorySchema),
});

export type HostState = z.infer<typeof hostStateSchema>;

export function hostStatePath(hostId: string): string {
  return `${HOST_STATE_DIRECTORY}/${hostId}.yaml`;
}
