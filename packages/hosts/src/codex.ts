/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HostCommandDefinition } from './commands';
import type { HostAdapter, HostCommandArtifact } from './host-adapter';

export class CodexHostAdapter implements HostAdapter {
  readonly id = 'codex';
  readonly name = 'Codex';
  readonly description = 'Codex project skills for Umbraloom workflows.';
  readonly rootDirectory = '.agents';

  renderCommands(commands: readonly HostCommandDefinition[]): readonly HostCommandArtifact[] {
    return commands.map((command) => ({
      path: `.agents/skills/${commandSkillName(command)}`,
      files: {
        'SKILL.md': renderCommandSkill(command),
      },
    }));
  }

  semanticSkillDirectory(moduleId: string): string {
    return `.agents/skills/${moduleId}`;
  }
}

function renderCommandSkill(command: HostCommandDefinition): string {
  return [
    '---',
    `name: ${yamlString(commandSkillName(command))}`,
    `description: ${yamlString(command.description)}`,
    '---',
    '',
    command.instructions.trim(),
    '',
  ].join('\n');
}

function commandSkillName(command: HostCommandDefinition): string {
  return `umbraloom-${command.id}`;
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}
