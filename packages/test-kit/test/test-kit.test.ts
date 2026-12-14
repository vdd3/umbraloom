/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FakeClock, SequentialIdGenerator, createTempDirectory } from '../src';

describe('FakeClock', () => {
  it('starts at a stable time and can advance', () => {
    const clock = new FakeClock(new Date('2026-02-03T04:05:06.000Z'));

    expect(clock.now().toISOString()).toBe('2026-02-03T04:05:06.000Z');

    clock.advance(1_000);
    expect(clock.now().toISOString()).toBe('2026-02-03T04:05:07.000Z');
  });

  it('does not leak its internal date', () => {
    const clock = new FakeClock();
    const value = clock.now();
    value.setUTCFullYear(1999);

    expect(clock.now().getUTCFullYear()).toBe(2026);
  });
});

describe('SequentialIdGenerator', () => {
  it('yields predictable identifiers', () => {
    const ids = new SequentialIdGenerator('core');

    expect(ids.next()).toBe('core-0001');
    expect(ids.next()).toBe('core-0002');
  });
});

describe('createTempDirectory', () => {
  it('creates an isolated directory and removes it', async () => {
    const temp = await createTempDirectory();

    await writeFile(join(temp.path, 'file.txt'), 'hello');
    expect((await stat(join(temp.path, 'file.txt'))).isFile()).toBe(true);

    await temp.cleanup();
    await expect(stat(temp.path)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
