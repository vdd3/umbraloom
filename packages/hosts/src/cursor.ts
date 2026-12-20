/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class CursorHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'cursor',
      name: 'Cursor',
      description: 'Cursor user skills for Umbraloom workflows.',
      rootDirectory: '.cursor',
      skillsDirectory: '.cursor/skills',
    });
  }
}
