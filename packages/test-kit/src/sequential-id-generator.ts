/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { IdGenerator } from '@umbraloom/engine';

export class SequentialIdGenerator implements IdGenerator<string> {
  private nextValue = 1;

  constructor(private readonly prefix = 'test') {}

  next(): string {
    const value = `${this.prefix}-${String(this.nextValue).padStart(4, '0')}`;
    this.nextValue += 1;
    return value;
  }
}
