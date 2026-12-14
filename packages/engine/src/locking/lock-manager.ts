/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

export interface LockManager {
  withLock<T>(key: string, callback: () => Promise<T>): Promise<T>;
}
