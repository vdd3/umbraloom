/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const businessRuleKindSchema = z.enum(['rule', 'entity', 'process', 'invariant', 'term']);

export const businessRuleSchema = z.object({
  id: idSchema,
  kind: businessRuleKindSchema,
  title: z.string().min(1),
  content: z.string().min(1),
  summary: z.string().default(''),
  projectIds: z.array(idSchema).default([]),
});

export type BusinessRule = z.infer<typeof businessRuleSchema>;
export type BusinessRuleKind = z.infer<typeof businessRuleKindSchema>;

export const businessLogicVersionSchema = z
  .object({
    schemaVersion: z.literal(1),
    version: z.number().int().positive(),
    baseVersion: z.number().int().positive().nullable(),
    source: z.enum(['initialization', 'delivery']),
    deliveryId: idSchema.nullable(),
    projectIds: z.array(idSchema),
    createdAt: z.string().min(1),
    rules: z.array(businessRuleSchema),
  })
  .superRefine((value, context) => {
    const ruleIds = new Set<string>();
    value.rules.forEach((rule, index) => {
      if (ruleIds.has(rule.id)) {
        context.addIssue({
          code: 'custom',
          path: ['rules', index, 'id'],
          message: `Duplicate business rule "${rule.id}".`,
        });
      }
      ruleIds.add(rule.id);
    });
  });

export type BusinessLogicVersion = z.infer<typeof businessLogicVersionSchema>;

export const businessLogicOperationSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('add'),
    rule: businessRuleSchema,
  }),
  z.object({
    op: z.literal('update'),
    ruleId: idSchema,
    kind: businessRuleKindSchema.optional(),
    title: z.string().min(1).optional(),
    content: z.string().min(1).optional(),
    summary: z.string().optional(),
    projectIds: z.array(idSchema).optional(),
  }),
  z.object({
    op: z.literal('remove'),
    ruleId: idSchema,
  }),
]);

export type BusinessLogicOperation = z.infer<typeof businessLogicOperationSchema>;

export const businessLogicDeltaSchema = z.object({
  schemaVersion: z.literal(1),
  baseVersion: z.number().int().positive().nullable(),
  source: z.enum(['initialization', 'delivery']),
  deliveryId: idSchema.nullable().default(null),
  projectIds: z.array(idSchema).min(1),
  operations: z.array(businessLogicOperationSchema).default([]),
});

export type BusinessLogicDelta = z.infer<typeof businessLogicDeltaSchema>;

export const BUSINESS_LOGIC_DIRECTORY = 'business';

export function businessLogicVersionPath(version: number): string {
  return `${BUSINESS_LOGIC_DIRECTORY}/v${String(version).padStart(4, '0')}.yaml`;
}
