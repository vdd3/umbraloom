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

export const stageWorkflowStageSchema = stageDefinitionSchema.extend({
  status: stageStatusSchema,
});

export const stageWorkflowSchema = z
  .object({
    schemaVersion: z.literal(2),
    deliveryId: idSchema,
    stages: z.array(stageWorkflowStageSchema).min(1),
  })
  .superRefine((workflow, context) => {
    const seenIds = new Set<string>();
    const statusRank = { done: 0, active: 1, pending: 2 };
    let activeCount = 0;
    let nonDoneCount = 0;
    let previousRank = -1;

    workflow.stages.forEach((stage, index) => {
      if (seenIds.has(stage.id)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stages', index, 'id'],
          message: `Stage ID "${stage.id}" is duplicated.`,
        });
      }
      seenIds.add(stage.id);

      const rank = statusRank[stage.status];
      if (rank < previousRank) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stages', index, 'status'],
          message:
            'Stage statuses must be ordered as done stages, at most one active stage, then pending stages.',
        });
      }
      previousRank = rank;

      if (stage.status === 'active') {
        activeCount += 1;
      }
      if (stage.status !== 'done') {
        nonDoneCount += 1;
      }
    });

    if (activeCount > 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['stages'],
        message: 'A stage workflow can have at most one active stage.',
      });
    }
    if (activeCount === 0 && nonDoneCount > 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['stages'],
        message: 'A stage workflow with pending stages must have an active stage.',
      });
    }
  });

export type StageStatus = z.infer<typeof stageStatusSchema>;
export type StageSpecKindMode = z.infer<typeof stageSpecKindModeSchema>;
export type StageDefinition = z.infer<typeof stageDefinitionSchema>;
export type StageWorkflowStage = z.infer<typeof stageWorkflowStageSchema>;
export type StageWorkflow = z.infer<typeof stageWorkflowSchema>;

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

export function defaultStageWorkflow(deliveryId: string): StageWorkflow {
  return {
    schemaVersion: 2,
    deliveryId,
    stages: DEFAULT_STAGE_PLAN.map((stage, index) => ({
      ...stage,
      status: index === 0 ? 'active' : 'pending',
    })),
  };
}

export function stageWorkflowPath(deliveryId: string): string {
  return `deliveries/${deliveryId}/workflow.yaml`;
}
