/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HostCommandDefinition } from './commands';
import type { HostAdapter, HostCommandArtifact } from './host-adapter';
import { renderSkill, yamlString } from './rendering';
import type { HostSkillDefinition } from './skills';

export class ClaudeCodeHostAdapter implements HostAdapter {
  readonly id = 'claude-code';
  readonly name = 'Claude Code';
  readonly description = 'Claude Code project commands and skills.';
  readonly rootDirectory = '.claude';

  renderCommands(commands: readonly HostCommandDefinition[]): readonly HostCommandArtifact[] {
    return [
      {
        path: '.claude/commands/umbraloom',
        files: Object.fromEntries(
          commands.map((command) => [`${command.id}.md`, renderCommand(command)]),
        ),
      },
    ];
  }

  renderSkills(skills: readonly HostSkillDefinition[]): readonly HostCommandArtifact[] {
    return skills.map((skill) => ({
      path: `.claude/skills/${skill.name}`,
      files: {
        'SKILL.md': renderSkill(skill),
      },
    }));
  }

  semanticSkillDirectory(moduleId: string): string {
    return `.claude/skills/${moduleId}`;
  }
}

function renderCommand(command: HostCommandDefinition): string {
  const lines = [
    '---',
    `description: ${yamlString(command.description)}`,
    ...(command.argumentHint === null
      ? []
      : [`argument-hint: ${yamlString(command.argumentHint)}`]),
    '---',
    '',
    command.instructions.trim(),
    ...(command.argumentHint === null
      ? []
      : ['', 'User-provided arguments (may be empty): $ARGUMENTS']),
    '',
  ];
  return lines.join('\n');
}
