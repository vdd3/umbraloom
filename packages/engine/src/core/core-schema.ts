/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const coreTypeSchema = z.enum(['personal', 'team']);

export const coreManifestSchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  name: z.string().min(1),
  type: coreTypeSchema,
  createdAt: z.string().min(1),
});

export type CoreType = z.infer<typeof coreTypeSchema>;
export type CoreManifest = z.infer<typeof coreManifestSchema>;

export const CORE_MANIFEST_FILE = 'core.yaml';
