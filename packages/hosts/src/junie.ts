/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class JetBrainsJunieHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'junie',
      name: 'JetBrains Junie',
      description: 'JetBrains Junie user skills for Umbraloom workflows.',
      rootDirectory: '.junie',
      skillsDirectory: '.junie/skills',
    });
  }
}
