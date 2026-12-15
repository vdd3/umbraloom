/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir } from 'node:fs/promises';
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

interface Workspace {
  temp: TempDirectory;
  runtime: UmbraloomRuntime;
  core: CoreHandle;
  clock: FakeClock;
}

async function createWorkspace(): Promise<Workspace> {
  const temp = await createTempDirectory();
  directories.push(temp);
  const home = join(temp.path, 'home');
  const clock = new FakeClock(new Date('2026-03-01T10:00:00.000Z'));
  const runtime = createUmbraloomRuntime({
    home,
    clock,
    ids: new SequentialIdGenerator(),
    lockOptions: { timeoutMs: 1000, retryDelayMs: 10 },
  });
  const core = await runtime.coreRegistry.initCore({
    name: 'Personal',
    type: 'personal',
    id: 'personal',
    location: join(home, 'cores', 'personal'),
  });
  const projectPath = join(temp.path, 'backend');
  await mkdir(projectPath);
  await runtime.projectRegistry.attachProject({
    projectPath,
    coreRef: core.manifest.id,
  });
  return { temp, runtime, core, clock };
}

describe('Delivery module version pinning', () => {
  it('pins, updates, and unpins module versions with audit events', async () => {
    const workspace = await createWorkspace();
    const delivery = await workspace.runtime.deliveries.create(workspace.core, {
      name: 'Order refunds',
      projectIds: ['backend'],
    });
    workspace.clock.advance(1000);

    const pinned = await workspace.runtime.deliveries.pinModule(
      workspace.core,
      delivery.id,
      'order-skill',
      '0.1.0',
    );
    expect(pinned.moduleVersions).toEqual({ 'order-skill': '0.1.0' });
    expect(pinned.updatedAt).not.toBe(delivery.updatedAt);

    await workspace.runtime.deliveries.pinModule(
      workspace.core,
      delivery.id,
      'alpha-skill',
      '1.0.0',
    );
    let stored = await workspace.runtime.deliveries.get(workspace.core, delivery.id);
    expect(Object.keys(stored.moduleVersions)).toEqual(['alpha-skill', 'order-skill']);
    expect(stored.moduleVersions).toEqual({
      'alpha-skill': '1.0.0',
      'order-skill': '0.1.0',
    });

    const eventsBeforeRepeat = await workspace.runtime.events.list(workspace.core, {
      deliveryId: delivery.id,
      type: 'delivery.module-pinned',
    });
    await workspace.runtime.deliveries.pinModule(
      workspace.core,
      delivery.id,
      'order-skill',
      '0.1.0',
    );
    expect(
      (
        await workspace.runtime.events.list(workspace.core, {
          deliveryId: delivery.id,
          type: 'delivery.module-pinned',
        })
      ).length,
    ).toBe(eventsBeforeRepeat.length);

    await workspace.runtime.deliveries.pinModule(
      workspace.core,
      delivery.id,
      'order-skill',
      '0.2.0',
    );
    const latestEvent = (
      await workspace.runtime.events.list(workspace.core, {
        deliveryId: delivery.id,
        type: 'delivery.module-pinned',
      })
    ).at(-1);
    expect(latestEvent?.payload).toMatchObject({
      moduleId: 'order-skill',
      version: '0.2.0',
      previousVersion: '0.1.0',
    });

    await workspace.runtime.deliveries.unpinModule(workspace.core, delivery.id, 'order-skill');
    stored = await workspace.runtime.deliveries.get(workspace.core, delivery.id);
    expect(stored.moduleVersions).toEqual({ 'alpha-skill': '1.0.0' });

    const unpinEventsBeforeRepeat = await workspace.runtime.events.list(workspace.core, {
      deliveryId: delivery.id,
      type: 'delivery.module-unpinned',
    });
    await workspace.runtime.deliveries.unpinModule(workspace.core, delivery.id, 'order-skill');
    expect(
      (
        await workspace.runtime.events.list(workspace.core, {
          deliveryId: delivery.id,
          type: 'delivery.module-unpinned',
        })
      ).length,
    ).toBe(unpinEventsBeforeRepeat.length);
  });

  it('validates module IDs and versions before writing', async () => {
    const workspace = await createWorkspace();
    const delivery = await workspace.runtime.deliveries.create(workspace.core, {
      name: 'Order refunds',
      projectIds: ['backend'],
    });

    await expect(
      workspace.runtime.deliveries.pinModule(workspace.core, delivery.id, 'Bad ID', '0.1.0'),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(
      workspace.runtime.deliveries.pinModule(workspace.core, delivery.id, 'order-skill', '1.0'),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });

    const stored = await workspace.runtime.deliveries.get(workspace.core, delivery.id);
    expect(stored.moduleVersions).toEqual({});
  });
});
