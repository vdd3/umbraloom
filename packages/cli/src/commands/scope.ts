/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CoreHandle, ProjectPointerLocation } from '@umbraloom/engine';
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
