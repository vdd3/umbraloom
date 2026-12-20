/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HostCommandDefinition } from './commands';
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

export function renderCommandSkill(
  command: HostCommandDefinition,
  extraFrontmatter: readonly string[] = [],
): string {
  return [
    '---',
    `name: ${yamlString(commandSkillName(command.id))}`,
    `description: ${yamlString(command.description)}`,
    ...extraFrontmatter,
    '---',
    '',
    command.instructions.trim(),
    '',
  ].join('\n');
}
