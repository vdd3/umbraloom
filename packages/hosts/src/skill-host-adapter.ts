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
  readonly projectRootDirectory?: string | undefined;
  readonly projectSkillsDirectory?: string | undefined;
  readonly commandFrontmatter?: readonly string[];
}

export class SkillHostAdapter implements HostAdapter {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly rootDirectory: string;
  readonly projectRootDirectory: string;

  constructor(private readonly options: SkillHostAdapterOptions) {
    this.id = options.id;
    this.name = options.name;
    this.description = options.description;
    this.rootDirectory = options.rootDirectory;
    this.projectRootDirectory = options.projectRootDirectory ?? options.rootDirectory;
  }

  renderCommands(commands: readonly HostCommandDefinition[]): readonly HostCommandArtifact[] {
    return this.renderCommandsWith(commands, this.options.skillsDirectory);
  }

  renderSkills(skills: readonly HostSkillDefinition[]): readonly HostCommandArtifact[] {
    return this.renderSkillsWith(skills, this.options.skillsDirectory);
  }

  renderProjectCommands(
    commands: readonly HostCommandDefinition[],
  ): readonly HostCommandArtifact[] {
    return this.renderCommandsWith(
      commands,
      this.options.projectSkillsDirectory ?? this.options.skillsDirectory,
    );
  }

  renderProjectSkills(skills: readonly HostSkillDefinition[]): readonly HostCommandArtifact[] {
    return this.renderSkillsWith(
      skills,
      this.options.projectSkillsDirectory ?? this.options.skillsDirectory,
    );
  }

  private renderCommandsWith(
    commands: readonly HostCommandDefinition[],
    skillsDirectory: string,
  ): readonly HostCommandArtifact[] {
    return commands.map((command) => ({
      path: `${skillsDirectory}/${commandSkillName(command.id)}`,
      files: {
        'SKILL.md': renderCommandSkill(command, this.options.commandFrontmatter),
      },
    }));
  }

  private renderSkillsWith(
    skills: readonly HostSkillDefinition[],
    skillsDirectory: string,
  ): readonly HostCommandArtifact[] {
    return skills.map((skill) => ({
      path: `${skillsDirectory}/${skill.name}`,
      files: {
        'SKILL.md': renderSkill(skill),
      },
    }));
  }
}
