/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';

export const specScopeSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('delivery'),
    deliveryId: idSchema,
  }),
  z.object({
    type: z.literal('project'),
    projectId: idSchema,
  }),
]);

export const specKindSchema = z.string().min(1);

export const specBasisTypeSchema = z.enum(['spec', 'source', 'knowledge', 'evidence']);
export type SpecBasisType = z.infer<typeof specBasisTypeSchema>;

export const specBasisInputSchema = z.object({
  type: specBasisTypeSchema,
  id: idSchema,
});
export type SpecBasisInput = z.infer<typeof specBasisInputSchema>;

export const specBasisReferenceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('spec'),
    id: idSchema,
    version: z.number().int().positive(),
  }),
  z.object({
    type: z.literal('source'),
    id: idSchema,
    version: z.number().int().positive(),
  }),
  z.object({
    type: z.literal('knowledge'),
    id: idSchema,
    revision: z.string().min(1),
  }),
  z.object({
    type: z.literal('evidence'),
    id: idSchema,
    revision: z.string().min(1),
  }),
]);
export type SpecBasisReference = z.infer<typeof specBasisReferenceSchema>;

export const specMetaSchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  title: z.string().min(1),
  kind: specKindSchema,
  scope: specScopeSchema,
  currentVersion: z.number().int().positive(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const specVersionSchema = z.object({
  schemaVersion: z.literal(1),
  id: idSchema,
  title: z.string().min(1),
  kind: specKindSchema,
  scope: specScopeSchema,
  version: z.number().int().positive(),
  content: z.string(),
  changeId: idSchema,
  createdAt: z.string().min(1),
  basis: z.array(specBasisReferenceSchema).default([]),
});

export type SpecScope = z.infer<typeof specScopeSchema>;
export type SpecMeta = z.infer<typeof specMetaSchema>;
export type SpecVersion = z.infer<typeof specVersionSchema>;
export type SpecDocument = {
  meta: SpecMeta;
  version: SpecVersion;
};

export interface CreateSpecVersionInput {
  id: string;
  title: string;
  kind: string;
  scope: SpecScope;
  content: string;
  changeId: string;
  basis?: readonly SpecBasisReference[] | undefined;
}

export interface UpdateSpecVersionInput {
  id: string;
  content: string;
  changeId: string;
  basis?: readonly SpecBasisReference[] | undefined;
}

export function specMetaPath(specId: string): string {
  return `specs/${specId}/meta.yaml`;
}

export function specVersionPath(specId: string, version: number): string {
  return `specs/${specId}/v${String(version).padStart(4, '0')}.yaml`;
}
