/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HostSkillDefinition } from './skills';

export function yamlString(value: string): string {
  return JSON.stringify(value);
}

export function commandSkillName(commandId: string): string {
  return `umbraloom-${commandId}`;
}

export function renderSkill(skill: HostSkillDefinition): string {
  return [
    '---',
    `name: ${yamlString(skill.name)}`,
    `description: ${yamlString(skill.description)}`,
    '---',
    '',
    skill.instructions.trim(),
    '',
  ].join('\n');
}
