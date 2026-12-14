/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { SystemClock, UuidGenerator } from '../src';

describe('default implementations', () => {
  it('provides the current time', () => {
    expect(new SystemClock().now()).toBeInstanceOf(Date);
  });

  it('generates UUID-shaped identifiers', () => {
    expect(new UuidGenerator().next()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
