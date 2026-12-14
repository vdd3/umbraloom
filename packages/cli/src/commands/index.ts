/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CliCommand } from './command';
import { CoreCommand } from './core';
import { DoctorCommand } from './doctor';
import { InitCommand } from './init';
import { ProjectCommand } from './project';

export type { CliCommand, CommandContext } from './command';

export function createDefaultCommands(): readonly CliCommand[] {
  return [new InitCommand(), new CoreCommand(), new ProjectCommand(), new DoctorCommand()];
}
