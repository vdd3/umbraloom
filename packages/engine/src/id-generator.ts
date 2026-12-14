/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { randomUUID } from 'node:crypto';

export interface IdGenerator<Id extends string = string> {
  next(): Id;
}

export class UuidGenerator implements IdGenerator<string> {
  next(): string {
    return randomUUID();
  }
}
