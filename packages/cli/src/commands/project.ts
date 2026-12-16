/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolve } from 'node:path';
import type { Command } from 'commander';
import type { CliCommand, CommandContext } from './command';

interface AddOptions {
  core?: string;
  name?: string;
  id?: string;
}

interface ListOptions {
  core?: string;
}

export class ProjectCommand implements CliCommand {
  readonly name = 'project';
  readonly description = 'Manage projects.';

  attach(program: Command, context: CommandContext): void {
    const project = program.command(this.name).description(this.description);

    project
      .command('add [path]')
      .description('Attach a project to a Core.')
      .option('-c, --core <core>', 'Core ID or name')
      .option('-n, --name <name>', 'Project name')
      .option('-i, --id <id>', 'Project ID')
      .action(async (path: string | undefined, options: AddOptions) => {
        const projectPath = resolve(context.cwd, path ?? '.');
        const attachment = await context.runtime.projectRegistry.attachProject({
          projectPath,
          coreRef: options.core,
          name: options.name,
          id: options.id,
        });

        console.log(
          `Attached project "${attachment.project.name}" (${attachment.project.id}) to Core "${attachment.core.manifest.name}" (${attachment.core.manifest.id}).`,
        );
      });

    project
      .command('remove [path]')
      .description('Detach this project pointer; the Core project record is kept.')
      .action(async (path: string | undefined) => {
        const target = resolve(context.cwd, path ?? '.');
        const removed = await context.runtime.projectRegistry.detachProject(target);
        console.log(
          `Detached project pointer from ${removed.projectPath}; the Core project record was kept.`,
        );
      });

    project
      .command('list')
      .description('List projects in a Core')
      .option('-c, --core <core>', 'Core ID or name')
      .action(async (options: ListOptions) => {
        const result = await context.runtime.projectRegistry.listProjects({
          projectPath: context.cwd,
          coreRef: options.core,
        });

        if (result.projects.length === 0) {
          console.log(
            `No projects are registered in Core "${result.core.manifest.name}" (${result.core.manifest.id}).`,
          );
          return;
        }

        console.log(
          `Projects in Core "${result.core.manifest.name}" (${result.core.manifest.id}):`,
        );
        for (const project of result.projects) {
          console.log(`  ${project.id}  ${project.name}`);
        }
      });
  }
}
