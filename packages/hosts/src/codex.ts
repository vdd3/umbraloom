/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class CodexHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'codex',
      name: 'Codex',
      description: 'Codex user skills for Umbraloom workflows.',
      rootDirectory: '.agents',
      skillsDirectory: '.agents/skills',
    });
  }
}
