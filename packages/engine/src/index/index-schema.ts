/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const coreRegistrationSchema = z.object({
  id: idSchema,
  backend: z.literal('folder'),
  location: z.string().min(1),
});

export const indexFileSchema = z.object({
  schemaVersion: z.literal(1),
  defaultCoreId: idSchema.nullable(),
  cores: z.array(coreRegistrationSchema),
});

export type CoreRegistration = z.infer<typeof coreRegistrationSchema>;
export type IndexFile = z.infer<typeof indexFileSchema>;

export function emptyIndex(): IndexFile {
  return {
    schemaVersion: 1,
    defaultCoreId: null,
    cores: [],
  };
}
