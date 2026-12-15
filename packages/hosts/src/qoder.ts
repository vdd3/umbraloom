/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HostCommandDefinition } from './commands';
import type { HostAdapter, HostCommandArtifact } from './host-adapter';
import { commandSkillName, yamlString } from './rendering';

export class QoderHostAdapter implements HostAdapter {
  readonly id = 'qoder';
  readonly name = 'Qoder';
  readonly description = 'Qoder CN CLI project commands and skills.';
  readonly rootDirectory = '.qoder';

  renderCommands(commands: readonly HostCommandDefinition[]): readonly HostCommandArtifact[] {
    return [
      {
        path: '.qoder/commands/umbraloom',
        files: Object.fromEntries(
          commands.map((command) => [`${command.id}.md`, renderCommand(command)]),
        ),
      },
    ];
  }

  semanticSkillDirectory(moduleId: string): string {
    return `.qoder/skills/${moduleId}`;
  }
}

function renderCommand(command: HostCommandDefinition): string {
  return [
    '---',
    `name: ${yamlString(commandSkillName(command.id))}`,
    `description: ${yamlString(command.description)}`,
    '---',
    '',
    command.instructions.trim(),
    '',
  ].join('\n');
}
