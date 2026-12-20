/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { assertSkillName, isValidSkillName, parseSkillDocument } from '../src';

describe('skill documents', () => {
  it('parses YAML frontmatter and the Markdown instruction body', () => {
    const document = parseSkillDocument(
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
    assertSkillName(document, 'order-skill', 'test');
  });

  it('rejects malformed frontmatter and missing bodies', () => {
    expect(() => parseSkillDocument('# No frontmatter', 'test')).toThrowError(
      expect.objectContaining({ code: 'SKILL_INVALID' }),
    );
    expect(() =>
      parseSkillDocument(['---', 'name: order-skill', 'description: Test', ''].join('\n'), 'test'),
    ).toThrowError(expect.objectContaining({ code: 'SKILL_INVALID' }));
    expect(() =>
      parseSkillDocument(
        ['---', 'name: order-skill', 'description: Test', '---', '', '   '].join('\n'),
        'test',
      ),
    ).toThrowError(expect.objectContaining({ code: 'SKILL_INVALID' }));
  });

  it('validates skill names and directory name alignment', () => {
    expect(isValidSkillName('order-skill')).toBe(true);
    expect(isValidSkillName('skill-2')).toBe(true);
    expect(isValidSkillName('OrderSkill')).toBe(false);
    expect(isValidSkillName('order--skill')).toBe(false);
    expect(isValidSkillName('-order')).toBe(false);
    expect(isValidSkillName('order-')).toBe(false);

    const document = parseSkillDocument(
      ['---', 'name: order-skill', 'description: Test', '---', '', 'Instructions.'].join('\n'),
      'test',
    );
    expect(() => assertSkillName(document, 'other-skill', 'test')).toThrowError(
      expect.objectContaining({ code: 'SKILL_INVALID' }),
    );
  });
});
