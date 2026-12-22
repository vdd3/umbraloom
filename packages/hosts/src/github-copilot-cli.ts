/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class GitHubCopilotCliHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'copilot-cli',
      name: 'GitHub Copilot CLI',
      description: 'GitHub Copilot CLI user skills for Umbraloom workflows.',
      rootDirectory: '.copilot',
      skillsDirectory: '.copilot/skills',
      projectRootDirectory: '.github',
      projectSkillsDirectory: '.github/skills',
    });
  }
}
