/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  assertSemanticSkillName,
  isValidSemanticSkillName,
  parseSemanticSkillDocument,
} from '../src';

describe('semantic skill files', () => {
  it('parses YAML frontmatter and the Markdown instruction body', () => {
    const document = parseSemanticSkillDocument(
      [
        '---',
        'name: order-skill',
        'description: Handle order workflows.',
        'metadata:',
        '  owner: team',
        '---',
        '',
        '# Order skill',
        '',
        'Follow these steps.',
      ].join('\n'),
      'test',
    );

    expect(document.frontmatter.name).toBe('order-skill');
    expect(document.frontmatter.description).toBe('Handle order workflows.');
    expect(document.body).toContain('Follow these steps.');
    assertSemanticSkillName(document, 'order-skill', 'test');
  });

  it('rejects malformed frontmatter and missing bodies', () => {
    expect(() => parseSemanticSkillDocument('# No frontmatter', 'test')).toThrowError(
      expect.objectContaining({ code: 'SEMANTIC_SKILL_INVALID' }),
    );
    expect(() =>
      parseSemanticSkillDocument(
        ['---', 'name: order-skill', 'description: Test', ''].join('\n'),
        'test',
      ),
    ).toThrowError(expect.objectContaining({ code: 'SEMANTIC_SKILL_INVALID' }));
    expect(() =>
      parseSemanticSkillDocument(
        ['---', 'name: order-skill', 'description: Test', '---', '', '   '].join('\n'),
        'test',
      ),
    ).toThrowError(expect.objectContaining({ code: 'SEMANTIC_SKILL_INVALID' }));
  });

  it('validates skill names and module name alignment', () => {
    expect(isValidSemanticSkillName('order-skill')).toBe(true);
    expect(isValidSemanticSkillName('skill-2')).toBe(true);
    expect(isValidSemanticSkillName('OrderSkill')).toBe(false);
    expect(isValidSemanticSkillName('order--skill')).toBe(false);
    expect(isValidSemanticSkillName('-order')).toBe(false);
    expect(isValidSemanticSkillName('order-')).toBe(false);

    const document = parseSemanticSkillDocument(
      ['---', 'name: order-skill', 'description: Test', '---', '', 'Instructions.'].join('\n'),
      'test',
    );
    expect(() => assertSemanticSkillName(document, 'other-skill', 'test')).toThrowError(
      expect.objectContaining({ code: 'SEMANTIC_SKILL_INVALID' }),
    );
  });
});
