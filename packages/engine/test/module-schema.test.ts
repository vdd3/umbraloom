/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  compareModuleVersions,
  ensureValidModuleVersion,
  isValidCapabilityId,
  isValidModuleVersion,
} from '../src';

describe('module contract validation', () => {
  it('accepts semantic versions and rejects malformed versions', () => {
    for (const version of [
      '0.0.0',
      '1.2.3',
      '1.2.3-beta.1',
      '1.2.3+build.7',
      '1.2.3-beta.1+exp.sha.5114f85',
    ]) {
      expect(isValidModuleVersion(version)).toBe(true);
    }

    for (const version of [
      '',
      '1.0',
      '01.2.3',
      '1.2.3-',
      '1.2.3+',
      '1.2.3-beta..1',
      '1.2.3-beta_1',
      'v1.2.3',
    ]) {
      expect(isValidModuleVersion(version)).toBe(false);
    }

    expect(ensureValidModuleVersion('1.2.3')).toBe('1.2.3');
    expect(() => ensureValidModuleVersion('1.0')).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT' }),
    );
  });

  it('orders pre-release and numeric identifiers using semantic version rules', () => {
    expect(compareModuleVersions('0.9.0', '0.10.0')).toBe(-1);
    expect(compareModuleVersions('1.0.0-alpha', '1.0.0')).toBe(-1);
    expect(compareModuleVersions('1.0.0-alpha.2', '1.0.0-alpha.10')).toBe(-1);
    expect(compareModuleVersions('1.0.0-alpha.1', '1.0.0-alpha')).toBe(1);
    expect(compareModuleVersions('1.0.0+build.1', '1.0.0+build.2')).toBe(0);
  });

  it('validates capability identifiers', () => {
    expect(isValidCapabilityId('skill.requirement-extraction')).toBe(true);
    expect(isValidCapabilityId('source.yuque')).toBe(true);
    expect(isValidCapabilityId('Skill.requirement')).toBe(false);
    expect(isValidCapabilityId('skill..requirements')).toBe(false);
    expect(isValidCapabilityId('skill.requirements!')).toBe(false);
  });
});
