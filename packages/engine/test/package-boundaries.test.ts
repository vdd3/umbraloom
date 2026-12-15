/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('package boundaries', () => {
  it('keeps the engine independent from hosts and test utilities', async () => {
    const contents = await readFile(new URL('../package.json', import.meta.url), 'utf8');
    const pkg = JSON.parse(contents) as { dependencies?: Record<string, string> };
    const dependencies = Object.keys(pkg.dependencies ?? {});

    expect(dependencies).not.toContain('@umbraloom/cli');
    expect(dependencies).not.toContain('@umbraloom/hosts');
    expect(dependencies).not.toContain('@umbraloom/test-kit');
  });
});
