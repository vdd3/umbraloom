/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';
import { moduleVersionSchema } from '../module/module-schema';

export const deliveryStatusSchema = z.enum(['active', 'archived']);

export const deliverySchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  name: z.string().min(1),
  projectIds: z.array(idSchema).min(1),
  status: deliveryStatusSchema,
  archiveNote: z.string().default(''),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  moduleVersions: z.record(idSchema, moduleVersionSchema).default({}),
});

export type Delivery = z.infer<typeof deliverySchema>;
export type DeliveryStatus = z.infer<typeof deliveryStatusSchema>;

export interface CreateDeliveryInput {
  name: string;
  projectIds: readonly string[];
  id?: string | undefined;
}

export function deliveryPath(deliveryId: string): string {
  return `deliveries/${deliveryId}/delivery.yaml`;
}
