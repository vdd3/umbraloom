/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class OpenCodeHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'opencode',
      name: 'OpenCode',
      description: 'OpenCode user skills for Umbraloom workflows.',
      rootDirectory: '.config/opencode',
      skillsDirectory: '.config/opencode/skills',
      projectRootDirectory: '.opencode',
      projectSkillsDirectory: '.opencode/skills',
    });
  }
}
