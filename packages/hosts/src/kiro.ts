/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class KiroHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'kiro',
      name: 'Kiro',
      description: 'Kiro user skills for Umbraloom workflows.',
      rootDirectory: '.kiro',
      skillsDirectory: '.kiro/skills',
    });
  }
}
