/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const domainEventSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  type: z.string().min(1),
  occurredAt: z.string().min(1),
  actor: z.string().min(1).nullable(),
  deliveryId: idSchema.nullable(),
  changeId: idSchema.nullable(),
  payload: z.record(z.string(), z.unknown()),
});

export type DomainEvent = z.infer<typeof domainEventSchema>;

export interface AppendEventInput {
  type: string;
  actor?: string | undefined;
  deliveryId?: string | undefined;
  changeId?: string | undefined;
  payload?: Record<string, unknown> | undefined;
}
