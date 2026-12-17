/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSemanticSkillName, parseSemanticSkillDocument } from '@umbraloom/engine';

export interface HostSkillDefinition {
  readonly name: string;
  readonly description: string;
  readonly instructions: string;
}

export function loadHostSkills(directory = findSkillsDirectory()): HostSkillDefinition[] {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const skillDirectory = join(directory, entry.name);
      const file = join(skillDirectory, 'SKILL.md');
      const content = readFileSync(file, 'utf8');
      const document = parseSemanticSkillDocument(content, file);
      assertSemanticSkillName(document, entry.name, file);
      return {
        name: document.frontmatter.name,
        description: document.frontmatter.description,
        instructions: document.body.trim(),
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));
}

function findSkillsDirectory(): string {
  const moduleDirectory = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(moduleDirectory, 'skills'),
    resolve(moduleDirectory, '..', '..', '..', 'skills'),
  ];
  const directory = candidates.find((candidate) => {
    return existsSync(candidate) && statSync(candidate).isDirectory();
  });
  if (!directory) {
    throw new Error(
      `Umbraloom built-in skills directory was not found. Looked in: ${candidates.join(', ')}`,
    );
  }
  return directory;
}

export const HOST_SKILLS: readonly HostSkillDefinition[] = loadHostSkills();
