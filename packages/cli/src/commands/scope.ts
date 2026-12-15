/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { EngineError, type CoreHandle, type ProjectPointerLocation } from '@umbraloom/engine';
import type { CommandContext } from './command';

export interface CwdScope {
  core: CoreHandle;
  project: ProjectPointerLocation | null;
  projectId: string | null;
}

export async function resolveCwdScope(context: CommandContext): Promise<CwdScope> {
  const project = await context.runtime.projectRegistry.getProjectPointer(context.cwd);
  const core = project
    ? await context.runtime.coreRegistry.resolveCoreById(project.pointer.coreId)
    : await context.runtime.coreRegistry.resolveCore();

  return {
    core,
    project,
    projectId: project?.pointer.projectId ?? null,
  };
}

export async function resolveSelectedDeliveryId(
  context: CommandContext,
  scope: CwdScope,
  explicitDeliveryId?: string,
): Promise<string> {
  if (explicitDeliveryId !== undefined) {
    return explicitDeliveryId;
  }

  const selected = await context.runtime.deliverySelection.current(scope.core, scope.projectId);
  if (!selected) {
    throw new EngineError(
      'NO_SELECTED_DELIVERY',
      'No delivery is selected for the current context.',
      'Run `umbraloom delivery list`, then `umbraloom delivery use <delivery-id>`, or pass --delivery <id>.',
    );
  }

  return selected.id;
}
