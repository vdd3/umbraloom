/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const deliverySelectionSchema = z.object({
  coreId: idSchema,
  projectId: idSchema.nullable(),
  branch: z.string().min(1).nullable().default(null),
  deliveryId: idSchema,
});

export const localContextSchema = z.object({
  schemaVersion: z.literal(1),
  selections: z.array(deliverySelectionSchema),
});

export type DeliverySelection = z.infer<typeof deliverySelectionSchema>;
export type LocalContext = z.infer<typeof localContextSchema>;

export const LOCAL_CONTEXT_PATH = 'context.yaml';

export function emptyLocalContext(): LocalContext {
  return { schemaVersion: 1, selections: [] };
}
