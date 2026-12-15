/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { slugify } from '../src';

describe('slugify', () => {
  it('normalizes names into bounded lowercase slugs', () => {
    expect(slugify('Order refunds', 'delivery')).toBe('order-refunds');
    expect(slugify('Café déjà vu', 'fallback')).toBe('cafe-deja-vu');
    expect(slugify('---Hello---', 'fallback')).toBe('hello');
    expect(slugify('订单退款', 'delivery')).toBe('delivery');
  });

  it('trims hyphens without regex backtracking', () => {
    const input = `${'-'.repeat(10_000)}Hello${'-'.repeat(10_000)}`;

    expect(slugify(input, 'fallback')).toBe('hello');
  });
});
