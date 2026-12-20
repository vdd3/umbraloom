/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class GeminiCliHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'gemini-cli',
      name: 'Gemini CLI',
      description: 'Gemini CLI user skills for Umbraloom workflows.',
      rootDirectory: '.gemini',
      skillsDirectory: '.gemini/skills',
    });
  }
}
