/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolve } from 'node:path';
import { EngineError } from '@umbraloom/engine';
import type { HostState } from '@umbraloom/hosts';
import type { CommandContext } from './command';

export async function resolveProjectHostPath(context: CommandContext): Promise<string> {
  const project = await context.runtime.projectRegistry.getProjectPointer(context.cwd);
  return resolve(project?.projectPath ?? context.cwd);
}

export async function ensureGlobalHostInstalled(
  context: CommandContext,
  hostId: string,
): Promise<void> {
  const adapter = context.hosts.getHost(hostId);
  const state = await context.hosts.status(hostId);
  if (!state) {
    throw new EngineError(
      'HOST_NOT_INSTALLED',
      `${adapter.name} is not installed globally.`,
      `Run \`umbraloom host install ${hostId}\` first, then \`umbraloom host init ${hostId}\`.`,
    );
  }
}

export async function installProjectHost(
  context: CommandContext,
  hostId: string,
  projectPath: string,
): Promise<HostState> {
  await ensureGlobalHostInstalled(context, hostId);
  return context.hosts.install({
    host: hostId,
    scope: 'project',
    projectPath,
  });
}
