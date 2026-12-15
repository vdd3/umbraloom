/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { EngineError } from '../errors';
import { parseYamlWithSchema } from '../yaml';

export const SEMANTIC_SKILL_FILE = 'SKILL.md';

export function isValidSemanticSkillName(value: string): boolean {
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

export const semanticSkillNameSchema = z
  .string()
  .refine(
    isValidSemanticSkillName,
    'Expected a lowercase name made of letters, digits, and single hyphens.',
  );

export const semanticSkillFrontmatterSchema = z
  .object({
    name: semanticSkillNameSchema,
    description: z.string().min(1).max(1024),
  })
  .passthrough();

export type SemanticSkillFrontmatter = z.infer<typeof semanticSkillFrontmatterSchema>;

export interface SemanticSkillDocument {
  frontmatter: SemanticSkillFrontmatter;
  body: string;
}

export function parseSemanticSkillDocument(content: string, source: string): SemanticSkillDocument {
  const normalized = content.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') {
    throw new EngineError(
      'SEMANTIC_SKILL_INVALID',
      `Semantic skill at ${source} is missing YAML frontmatter.`,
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
      'SEMANTIC_SKILL_INVALID',
      `Semantic skill at ${source} has no closing YAML frontmatter delimiter.`,
      'Close the YAML frontmatter block with a --- line.',
    );
  }

  const frontmatterContent = lines.slice(1, closingIndex).join('\n');
  const body = lines.slice(closingIndex + 1).join('\n');
  if (body.trim().length === 0) {
    throw new EngineError(
      'SEMANTIC_SKILL_INVALID',
      `Semantic skill at ${source} has no instruction body.`,
      'Add Markdown instructions after the YAML frontmatter.',
    );
  }

  const frontmatter = parseYamlWithSchema(
    frontmatterContent,
    semanticSkillFrontmatterSchema,
    `Semantic skill at ${source}`,
    'SEMANTIC_SKILL_INVALID',
  );
  return { frontmatter, body };
}

export function assertSemanticSkillName(
  document: SemanticSkillDocument,
  expectedModuleId: string,
  source: string,
): void {
  if (document.frontmatter.name !== expectedModuleId) {
    throw new EngineError(
      'SEMANTIC_SKILL_INVALID',
      `Semantic skill at ${source} declares name "${document.frontmatter.name}", but its module ID is "${expectedModuleId}".`,
      'Use the module ID as the SKILL.md frontmatter name.',
    );
  }
}
