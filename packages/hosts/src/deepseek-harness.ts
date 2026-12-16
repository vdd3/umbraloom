/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HostCommandDefinition } from './commands';
import type { HostAdapter, HostCommandArtifact } from './host-adapter';
import { commandSkillName, renderSkill, yamlString } from './rendering';
import type { HostSkillDefinition } from './skills';

export class DeepSeekHarnessHostAdapter implements HostAdapter {
  readonly id = 'deepseek-harness';
  readonly name = 'DeepSeek Harness';
  readonly description = 'DeepSeek Harness project skills for Umbraloom workflows.';
  readonly rootDirectory = '.dsh';

  renderCommands(commands: readonly HostCommandDefinition[]): readonly HostCommandArtifact[] {
    return commands.map((command) => ({
      path: `.dsh/skills/${commandSkillName(command.id)}`,
      files: {
        'SKILL.md': renderCommandSkill(command),
      },
    }));
  }

  renderSkills(skills: readonly HostSkillDefinition[]): readonly HostCommandArtifact[] {
    return skills.map((skill) => ({
      path: `.dsh/skills/${skill.name}`,
      files: {
        'SKILL.md': renderSkill(skill),
      },
    }));
  }

  semanticSkillDirectory(moduleId: string): string {
    return `.dsh/skills/${moduleId}`;
  }
}

function renderCommandSkill(command: HostCommandDefinition): string {
  return [
    '---',
    `name: ${yamlString(commandSkillName(command.id))}`,
    `description: ${yamlString(command.description)}`,
    'disable-model-invocation: true',
    'user-invocable: true',
    '---',
    '',
    command.instructions.trim(),
    '',
  ].join('\n');
}
