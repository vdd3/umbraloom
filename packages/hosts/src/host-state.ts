/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '@umbraloom/engine';

export const hostCommandDirectorySchema = z.object({
  kind: z.literal('commands'),
  path: z.string().min(1),
});

export const hostBuiltinSkillDirectorySchema = z.object({
  kind: z.literal('builtin-skill'),
  path: z.string().min(1),
});

export const hostStateDirectorySchema = z.discriminatedUnion('kind', [
  hostCommandDirectorySchema,
  hostBuiltinSkillDirectorySchema,
]);

export type HostStateDirectory = z.infer<typeof hostStateDirectorySchema>;

export const hostStateSchema = z.object({
  schemaVersion: z.literal(1),
  host: idSchema,
  directories: z.array(hostStateDirectorySchema),
});

export type HostState = z.infer<typeof hostStateSchema>;

export function hostStatePath(hostId: string): string {
  return `${hostId}.yaml`;
}
