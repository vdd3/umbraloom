/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HostCommandDefinition } from './commands';
import type { HostAdapter, HostCommandArtifact } from './host-adapter';
import { commandSkillName, renderCommandSkill, renderSkill } from './rendering';
import type { HostSkillDefinition } from './skills';

export interface SkillHostAdapterOptions {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly rootDirectory: string;
  readonly skillsDirectory: string;
  readonly commandFrontmatter?: readonly string[];
}

export class SkillHostAdapter implements HostAdapter {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly rootDirectory: string;

  constructor(private readonly options: SkillHostAdapterOptions) {
    this.id = options.id;
    this.name = options.name;
    this.description = options.description;
    this.rootDirectory = options.rootDirectory;
  }

  renderCommands(commands: readonly HostCommandDefinition[]): readonly HostCommandArtifact[] {
    return commands.map((command) => ({
      path: `${this.options.skillsDirectory}/${commandSkillName(command.id)}`,
      files: {
        'SKILL.md': renderCommandSkill(command, this.options.commandFrontmatter),
      },
    }));
  }

  renderSkills(skills: readonly HostSkillDefinition[]): readonly HostCommandArtifact[] {
    return skills.map((skill) => ({
      path: `${this.options.skillsDirectory}/${skill.name}`,
      files: {
        'SKILL.md': renderSkill(skill),
      },
    }));
  }
}
