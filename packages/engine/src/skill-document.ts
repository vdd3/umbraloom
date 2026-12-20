/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { EngineError } from './errors';
import { parseYamlWithSchema } from './yaml';

export function isValidSkillName(value: string): boolean {
  if (value.length === 0 || value.length > 64) {
    return false;
  }
  if (value[0] === '-' || value[value.length - 1] === '-') {
    return false;
  }

  let previousWasHyphen = false;
  for (const char of value) {
    if (char === '-') {
      if (previousWasHyphen) {
        return false;
      }
      previousWasHyphen = true;
      continue;
    }

    previousWasHyphen = false;
    if (!((char >= 'a' && char <= 'z') || (char >= '0' && char <= '9'))) {
      return false;
    }
  }

  return true;
}

export const skillNameSchema = z
  .string()
  .refine(
    isValidSkillName,
    'Expected a lowercase name made of letters, digits, and single hyphens.',
  );

export const skillFrontmatterSchema = z
  .object({
    name: skillNameSchema,
    description: z.string().min(1).max(1024),
  })
  .passthrough();

export type SkillFrontmatter = z.infer<typeof skillFrontmatterSchema>;

export interface SkillDocument {
  frontmatter: SkillFrontmatter;
  body: string;
}

export function parseSkillDocument(content: string, source: string): SkillDocument {
  const normalized = content.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') {
    throw new EngineError(
      'SKILL_INVALID',
      `Skill at ${source} is missing YAML frontmatter.`,
      'Start SKILL.md with a YAML frontmatter block delimited by --- lines.',
    );
  }

  let closingIndex = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index]?.trim() === '---') {
      closingIndex = index;
      break;
    }
  }
  if (closingIndex === -1) {
    throw new EngineError(
      'SKILL_INVALID',
      `Skill at ${source} has no closing YAML frontmatter delimiter.`,
      'Close the YAML frontmatter block with a --- line.',
    );
  }

  const frontmatterContent = lines.slice(1, closingIndex).join('\n');
  const body = lines.slice(closingIndex + 1).join('\n');
  if (body.trim().length === 0) {
    throw new EngineError(
      'SKILL_INVALID',
      `Skill at ${source} has no instruction body.`,
      'Add Markdown instructions after the YAML frontmatter.',
    );
  }

  const frontmatter = parseYamlWithSchema(
    frontmatterContent,
    skillFrontmatterSchema,
    `Skill at ${source}`,
    'SKILL_INVALID',
  );
  return { frontmatter, body };
}

export function assertSkillName(
  document: SkillDocument,
  expectedName: string,
  source: string,
): void {
  if (document.frontmatter.name !== expectedName) {
    throw new EngineError(
      'SKILL_INVALID',
      `Skill at ${source} declares name "${document.frontmatter.name}", but its directory is "${expectedName}".`,
      'Use the skill directory name as the SKILL.md frontmatter name.',
    );
  }
}
