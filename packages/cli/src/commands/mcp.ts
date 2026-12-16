/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Command } from 'commander';
import { startUmbraloomMcpServer } from '../mcp-server';
import type { CliCommand, CommandContext } from './command';

export class McpCommand implements CliCommand {
  readonly name = 'mcp';
  readonly description = 'Start the Umbraloom MCP server over stdio.';

  attach(program: Command, context: CommandContext): void {
    program
      .command(this.name)
      .description(this.description)
      .action(async () => {
        await startUmbraloomMcpServer(context);
      });
  }
}
