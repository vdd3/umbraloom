/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '@umbraloom/engine';

const DEFAULT_TIME = new Date('2026-01-01T00:00:00.000Z');

export class FakeClock implements Clock {
  private current: Date;

  constructor(initial = DEFAULT_TIME) {
    this.current = new Date(initial);
  }

  now(): Date {
    return new Date(this.current);
  }

  set(date: Date): void {
    this.current = new Date(date);
  }

  advance(milliseconds: number): void {
    this.current = new Date(this.current.getTime() + milliseconds);
  }
}
