/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CliCommand } from './command';
import { ChangeCommand } from './change';
import { CoreCommand } from './core';
import { DeliveryCommand } from './delivery';
import { DoctorCommand } from './doctor';
import { HostCommand } from './host';
import { InitCommand } from './init';
import { KnowledgeCommand } from './knowledge';
import { McpCommand } from './mcp';
import { ModuleCommand } from './module';
import { ProjectCommand } from './project';
import { RecallCommand } from './recall';
import { SourceCommand } from './source';
import { SpecCommand } from './spec';
import { StageCommand } from './stage';
import { StatusCommand } from './status';
import { TaskCommand } from './task';

export type { CliCommand, CommandContext } from './command';

export function createDefaultCommands(): readonly CliCommand[] {
  return [
    new InitCommand(),
    new CoreCommand(),
    new ProjectCommand(),
    new ModuleCommand(),
    new DeliveryCommand(),
    new ChangeCommand(),
    new SpecCommand(),
    new StageCommand(),
    new SourceCommand(),
    new TaskCommand(),
    new KnowledgeCommand(),
    new RecallCommand(),
    new McpCommand(),
    new HostCommand(),
    new StatusCommand(),
    new DoctorCommand(),
  ];
}
