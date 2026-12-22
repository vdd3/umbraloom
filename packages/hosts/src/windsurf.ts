/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class WindsurfHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'windsurf',
      name: 'Windsurf',
      description: 'Windsurf user skills for Umbraloom workflows.',
      rootDirectory: '.codeium/windsurf',
      skillsDirectory: '.codeium/windsurf/skills',
      projectRootDirectory: '.windsurf',
      projectSkillsDirectory: '.windsurf/skills',
    });
  }
}
