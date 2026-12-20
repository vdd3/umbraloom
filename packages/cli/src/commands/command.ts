/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import type { Clock, IdGenerator, UmbraloomRuntime } from '@umbraloom/engine';
import type { HostIntegrationService } from '@umbraloom/hosts';

export interface CommandContext {
  readonly version: string;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly cwd: string;
  readonly runtime: UmbraloomRuntime;
  readonly hosts: HostIntegrationService;
  readonly resolveBranch: (projectPath: string) => Promise<string | null>;
}

export interface CliCommand {
  readonly name: string;
  readonly description: string;
  attach(program: Command, context: CommandContext): void;
}
