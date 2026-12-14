/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { NotImplementedError } from '../errors';
import type { CliCommand } from './command';

export class UnimplementedCommand implements CliCommand {
  constructor(
    readonly name: string,
    readonly description: string,
    private readonly plannedFor: string,
  ) {}

  attach(program: Command): void {
    program
      .command(this.name)
      .description(this.description)
      .action(() => {
        throw new NotImplementedError(
          `${this.name} is not available yet (planned for ${this.plannedFor}).`,
        );
      });
  }
}
