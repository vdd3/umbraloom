/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { idSchema } from '../ids';
import { specKindSchema } from '../spec/spec-schema';

export const stageStatusSchema = z.enum(['pending', 'active', 'done']);

export const stageDefinitionSchema = z.object({
  id: idSchema,
  title: z.string().min(1),
  description: z.string().default(''),
  specKind: specKindSchema,
});

export const stageWorkflowStageSchema = stageDefinitionSchema.extend({
  status: stageStatusSchema,
});

export const stageWorkflowSchema = z
  .object({
    schemaVersion: z.literal(1),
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
export type StageDefinition = z.infer<typeof stageDefinitionSchema>;
export type StageWorkflowStage = z.infer<typeof stageWorkflowStageSchema>;
export type StageWorkflow = z.infer<typeof stageWorkflowSchema>;

export const DEFAULT_STAGE_PLAN: readonly StageDefinition[] = [
  {
    id: 'requirements',
    title: 'Requirements',
    description: 'Capture product intent and acceptance criteria.',
    specKind: 'requirement',
  },
  {
    id: 'design',
    title: 'Design',
    description: 'Define the architecture, contracts, and constraints.',
    specKind: 'design',
  },
  {
    id: 'framework',
    title: 'Framework',
    description: 'Create the structural skeleton and interfaces before filling content.',
    specKind: 'framework',
  },
  {
    id: 'fill',
    title: 'Fill',
    description: 'Fill the framework with behavior and content.',
    specKind: 'implementation',
  },
  {
    id: 'verify',
    title: 'Verify',
    description: 'Verify the delivered behavior and record evidence.',
    specKind: 'verification',
  },
];

export function defaultStageWorkflow(deliveryId: string): StageWorkflow {
  return {
    schemaVersion: 1,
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
