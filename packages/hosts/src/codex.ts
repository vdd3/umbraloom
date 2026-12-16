/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HostCommandDefinition } from './commands';
import type { HostAdapter, HostCommandArtifact } from './host-adapter';
import { commandSkillName, renderSkill, yamlString } from './rendering';
import type { HostSkillDefinition } from './skills';

export class CodexHostAdapter implements HostAdapter {
  readonly id = 'codex';
  readonly name = 'Codex';
  readonly description = 'Codex project skills for Umbraloom workflows.';
  readonly rootDirectory = '.agents';

  renderCommands(commands: readonly HostCommandDefinition[]): readonly HostCommandArtifact[] {
    return commands.map((command) => ({
      path: `.agents/skills/${commandSkillName(command.id)}`,
      files: {
        'SKILL.md': renderCommandSkill(command),
      },
    }));
  }

  renderSkills(skills: readonly HostSkillDefinition[]): readonly HostCommandArtifact[] {
    return skills.map((skill) => ({
      path: `.agents/skills/${skill.name}`,
      files: {
        'SKILL.md': renderSkill(skill),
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
    `name: ${yamlString(commandSkillName(command.id))}`,
    `description: ${yamlString(command.description)}`,
    '---',
    '',
    command.instructions.trim(),
    '',
  ].join('\n');
}
