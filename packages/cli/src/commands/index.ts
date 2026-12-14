/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CliCommand } from './command';
import { UnimplementedCommand } from './unimplemented-command';

export type { CliCommand, CommandContext } from './command';

export function createDefaultCommands(): readonly CliCommand[] {
  return [
    new UnimplementedCommand('init', 'Initialize a workspace.', 'P1'),
    new UnimplementedCommand('core', 'Manage cores.', 'P1'),
    new UnimplementedCommand('project', 'Manage projects.', 'P1'),
    new UnimplementedCommand('doctor', 'Check the environment and tool health.', 'P1'),
  ];
}
