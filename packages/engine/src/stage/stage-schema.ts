/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';
import { specKindSchema } from '../spec/spec-schema';
import { parseYamlWithSchema } from '../yaml';

export const stageStatusSchema = z.enum(['pending', 'active', 'done']);
export const stageSpecKindModeSchema = z.enum(['all', 'any']);

export const stageDefinitionSchema = z.object({
  id: idSchema,
  title: z.string().min(1),
  description: z.string().default(''),
  specKinds: z.array(specKindSchema).min(1),
  specKindMode: stageSpecKindModeSchema.default('all'),
});

export type StageSpecKindMode = z.infer<typeof stageSpecKindModeSchema>;
export type StageDefinition = z.infer<typeof stageDefinitionSchema>;

export const stageTemplateSchema = z.object({
  schemaVersion: z.literal(3),
  deliveryId: idSchema,
  stages: z.array(stageDefinitionSchema).min(1),
});

export type StageTemplate = z.infer<typeof stageTemplateSchema>;

export const legacyStageWorkflowSchema = z.object({
  schemaVersion: z.literal(2),
  deliveryId: idSchema,
  stages: z
    .array(
      stageDefinitionSchema.extend({
        status: stageStatusSchema,
      }),
    )
    .min(1),
});

export type LegacyStageWorkflow = z.infer<typeof legacyStageWorkflowSchema>;

export const stageWorkflowFileSchema = z.discriminatedUnion('schemaVersion', [
  stageTemplateSchema,
  legacyStageWorkflowSchema,
]);

export const stagePlanSchema = z
  .object({
    schemaVersion: z.literal(2),
    stages: z.array(stageDefinitionSchema.strict()).min(1),
  })
  .strict()
  .superRefine((plan, context) => {
    const seenIds = new Set<string>();
    plan.stages.forEach((stage, index) => {
      if (seenIds.has(stage.id)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stages', index, 'id'],
          message: `Stage ID "${stage.id}" is duplicated.`,
        });
      }
      seenIds.add(stage.id);
    });
  });

export type StagePlan = z.infer<typeof stagePlanSchema>;

export function parseStagePlan(content: string, source: string): StagePlan {
  return parseYamlWithSchema(content, stagePlanSchema, source, 'STAGE_INVALID');
}

export const DEFAULT_STAGE_PLAN: readonly StageDefinition[] = [
  {
    id: 'requirements',
    title: 'Requirements',
    description: 'Capture product intent and acceptance criteria.',
    specKinds: ['requirement'],
    specKindMode: 'all',
  },
  {
    id: 'system-analysis',
    title: 'System Analysis',
    description: 'Analyze the system, contracts, and implementation constraints.',
    specKinds: ['system-analysis'],
    specKindMode: 'all',
  },
  {
    id: 'framework',
    title: 'Framework',
    description: 'Create the structural skeleton and interfaces before filling content.',
    specKinds: ['framework'],
    specKindMode: 'all',
  },
  {
    id: 'fill',
    title: 'Fill',
    description: 'Fill the framework with behavior and content.',
    specKinds: ['implementation'],
    specKindMode: 'all',
  },
  {
    id: 'verify',
    title: 'Verify',
    description: 'Verify the delivered behavior using test analysis or test cases.',
    specKinds: ['test-analysis', 'test-case'],
    specKindMode: 'any',
  },
];

export function defaultStageTemplate(deliveryId: string): StageTemplate {
  return {
    schemaVersion: 3,
    deliveryId,
    stages: DEFAULT_STAGE_PLAN.map((stage) => ({ ...stage, specKinds: [...stage.specKinds] })),
  };
}

export function stageTemplatePath(deliveryId: string): string {
  return `deliveries/${deliveryId}/workflow.yaml`;
}
