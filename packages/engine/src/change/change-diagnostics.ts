/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Change } from './change-schema';

export interface ChangePlanDiagnostics {
  targetSpecIds: string[];
  coveredTargetSpecIds: string[];
  uncoveredTargetSpecIds: string[];
  totalTasks: number;
  doneTasks: number;
  remainingTasks: number;
  warnings: string[];
}

export function diagnoseChangePlan(
  change: Pick<Change, 'targets' | 'tasks'>,
): ChangePlanDiagnostics {
  const targetSpecIds = change.targets.map((target) => target.specId);
  const taskSpecIds = new Set(change.tasks.flatMap((task) => task.specIds));
  const coveredTargetSpecIds = targetSpecIds.filter((specId) => taskSpecIds.has(specId));
  const uncoveredTargetSpecIds = targetSpecIds.filter((specId) => !taskSpecIds.has(specId));
  const doneTasks = change.tasks.filter((task) => task.status === 'done').length;
  const remainingTasks = change.tasks.length - doneTasks;
  const warnings: string[] = [];

  if (change.tasks.length === 0) {
    warnings.push('No implementation tasks are planned.');
  } else if (uncoveredTargetSpecIds.length > 0) {
    warnings.push(`Target specs not referenced by any task: ${uncoveredTargetSpecIds.join(', ')}.`);
  }
  if (remainingTasks > 0) {
    warnings.push(`${remainingTasks} task(s) are not done.`);
  }

  return {
    targetSpecIds,
    coveredTargetSpecIds,
    uncoveredTargetSpecIds,
    totalTasks: change.tasks.length,
    doneTasks,
    remainingTasks,
    warnings,
  };
}
