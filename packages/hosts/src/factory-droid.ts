/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class FactoryDroidHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'factory-droid',
      name: 'Factory Droid',
      description: 'Factory Droid user skills for Umbraloom workflows.',
      rootDirectory: '.factory',
      skillsDirectory: '.factory/skills',
    });
  }
}
