/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface TempDirectory {
  path: string;
  cleanup(): Promise<void>;
}

export async function createTempDirectory(prefix = 'umbraloom-test-'): Promise<TempDirectory> {
  const path = await mkdtemp(join(tmpdir(), prefix));

  return {
    path,
    cleanup: () => rm(path, { recursive: true, force: true }),
  };
}
