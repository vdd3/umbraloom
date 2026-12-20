/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { SkillHostAdapter } from './skill-host-adapter';

export class DeepSeekHarnessHostAdapter extends SkillHostAdapter {
  constructor() {
    super({
      id: 'deepseek-harness',
      name: 'DeepSeek Harness',
      description: 'DeepSeek Harness user skills for Umbraloom workflows.',
      rootDirectory: '.dsh',
      skillsDirectory: '.dsh/skills',
      commandFrontmatter: ['disable-model-invocation: true', 'user-invocable: true'],
    });
  }
}
