/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FakeClock, createTempDirectory, type TempDirectory } from '@umbraloom/test-kit';
import { FolderStorageProvider, createUmbraloomRuntime, type UmbraloomRuntime } from '../src';

const directories: TempDirectory[] = [];

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

async function createWorkspace(): Promise<{
  temp: TempDirectory;
  home: string;
  runtime: UmbraloomRuntime;
}> {
  const temp = await createTempDirectory();
  directories.push(temp);
  const home = join(temp.path, 'home');
  const clock = new FakeClock(new Date('2026-02-03T04:05:06.000Z'));
  const runtime = createUmbraloomRuntime({
    home,
    clock,
    lockOptions: { timeoutMs: 1000, retryDelayMs: 10 },
  });
  return { temp, home, runtime };
}

describe('CoreRegistry', () => {
  it('initializes a personal Core and registers it as the default', async () => {
    const { home, runtime } = await createWorkspace();
    const location = join(home, 'cores', 'personal');

    const handle = await runtime.coreRegistry.initCore({
      name: 'Personal',
      type: 'personal',
      id: 'personal',
      location,
    });

    expect(handle.manifest).toMatchObject({
      schemaVersion: 1,
      id: 'personal',
      name: 'Personal',
      type: 'personal',
      createdAt: '2026-02-03T04:05:06.000Z',
    });
    expect(await new FolderStorageProvider(location).read('core.yaml')).toContain('id: personal');

    const cores = await runtime.coreRegistry.listCores();
    expect(cores).toHaveLength(1);
    expect(cores[0]).toMatchObject({
      isDefault: true,
      error: null,
      registration: { id: 'personal', backend: 'folder', location },
    });
    expect(cores[0]?.manifest?.id).toBe('personal');
  });

  it('joins a team Core from another local index', async () => {
    const first = await createWorkspace();
    const sharedLocation = join(first.temp.path, 'shared-core');
    await first.runtime.coreRegistry.initCore({
      name: 'Acme',
      type: 'team',
      id: 'acme',
      location: sharedLocation,
    });

    const secondHome = join(first.temp.path, 'home-2');
    const second = createUmbraloomRuntime({
      home: secondHome,
      clock: new FakeClock(new Date('2026-02-03T04:05:06.000Z')),
    });

    const joined = await second.coreRegistry.joinCore(sharedLocation);
    expect(joined.manifest).toMatchObject({ id: 'acme', name: 'Acme', type: 'team' });

    const cores = await second.coreRegistry.listCores();
    expect(cores).toHaveLength(1);
    expect(cores[0]?.isDefault).toBe(true);
    expect(cores[0]?.registration.location).toBe(sharedLocation);
  });

  it('supports multiple Cores and switches the default by name', async () => {
    const { temp, home, runtime } = await createWorkspace();

    await runtime.coreRegistry.initCore({
      name: 'Personal',
      type: 'personal',
      id: 'personal',
      location: join(home, 'cores', 'personal'),
    });
    await runtime.coreRegistry.initCore({
      name: 'Acme',
      type: 'team',
      id: 'acme',
      location: join(temp.path, 'acme-core'),
    });

    let cores = await runtime.coreRegistry.listCores();
    expect(cores.map((entry) => entry.registration.id)).toEqual(['personal', 'acme']);
    expect(cores.find((entry) => entry.isDefault)?.registration.id).toBe('personal');

    await runtime.coreRegistry.useCore('Acme');

    cores = await runtime.coreRegistry.listCores();
    expect(cores.find((entry) => entry.isDefault)?.registration.id).toBe('acme');
  });

  it('reports an unavailable Core and an invalid index clearly', async () => {
    const { home, runtime } = await createWorkspace();
    const location = join(home, 'cores', 'personal');

    await runtime.coreRegistry.initCore({
      name: 'Personal',
      type: 'personal',
      id: 'personal',
      location,
    });

    await rm(location, { recursive: true, force: true });
    await expect(runtime.coreRegistry.resolveCore('personal')).rejects.toMatchObject({
      code: 'CORE_UNAVAILABLE',
    });

    const invalid = await createWorkspace();
    await new FolderStorageProvider(invalid.home).write('index.yaml', 'cores: not-an-array');
    await expect(invalid.runtime.coreRegistry.listCores()).rejects.toMatchObject({
      code: 'INDEX_INVALID',
    });
  });
});
