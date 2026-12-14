/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FakeClock,
  SequentialIdGenerator,
  createTempDirectory,
  type TempDirectory,
} from '@umbraloom/test-kit';
import { createUmbraloomRuntime, type CoreHandle, type UmbraloomRuntime } from '../src';

const directories: TempDirectory[] = [];

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

async function createWorkspace(): Promise<{
  runtime: UmbraloomRuntime;
  core: CoreHandle;
}> {
  const temp = await createTempDirectory();
  directories.push(temp);
  const home = join(temp.path, 'home');
  const runtime = createUmbraloomRuntime({
    home,
    clock: new FakeClock(new Date('2026-03-01T10:00:00.000Z')),
    ids: new SequentialIdGenerator(),
    lockOptions: { timeoutMs: 1000, retryDelayMs: 10 },
  });
  const core = await runtime.coreRegistry.initCore({
    name: 'Personal',
    type: 'personal',
    id: 'personal',
    location: join(home, 'cores', 'personal'),
  });
  return { runtime, core };
}

describe('KnowledgeStore', () => {
  it('stores knowledge candidates and links them to source events', async () => {
    const { runtime, core } = await createWorkspace();
    const event = await runtime.events.append(core, {
      type: 'note.recorded',
      payload: { text: 'Use a folder backend in P1.' },
    });

    const candidate = await runtime.knowledge.add(core, {
      kind: 'decision',
      title: 'Storage backend',
      content: 'Use the folder backend in P1.',
      sourceEventIds: [event.id],
    });
    const confirmed = await runtime.knowledge.add(core, {
      kind: 'glossary',
      title: 'Core',
      content: 'A directory that holds authoritative content.',
      status: 'confirmed',
    });

    expect(candidate).toMatchObject({
      kind: 'decision',
      status: 'candidate',
      sourceEventIds: [event.id],
    });
    expect(confirmed.status).toBe('confirmed');
    expect((await runtime.knowledge.get(core, candidate.id)).title).toBe('Storage backend');
    expect(await runtime.knowledge.list(core)).toHaveLength(2);
    expect(
      (await runtime.knowledge.list(core, { status: 'candidate' })).map((entry) => entry.id),
    ).toEqual([candidate.id]);

    await expect(runtime.knowledge.get(core, 'missing-entry')).rejects.toMatchObject({
      code: 'KNOWLEDGE_NOT_FOUND',
    });
  });
});
