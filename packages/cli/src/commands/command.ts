/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import type { Clock, IdGenerator } from '@umbraloom/engine';

export interface CommandContext {
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface CliCommand {
  readonly name: string;
  readonly description: string;
  attach(program: Command, context: CommandContext): void;
}
