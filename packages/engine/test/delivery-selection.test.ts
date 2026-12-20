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
}

async function createWorkspace(): Promise<Workspace> {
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
  return { temp, runtime, core };
}

async function attachProject(workspace: Workspace, directoryName: string) {
  const projectPath = join(workspace.temp.path, directoryName);
  await mkdir(projectPath);
  const attachment = await workspace.runtime.projectRegistry.attachProject({
    projectPath,
    coreRef: workspace.core.manifest.id,
  });
  return attachment.project.id;
}

describe('DeliverySelectionService', () => {
  it('stores selections per project and core root, and clears stale selections', async () => {
    const workspace = await createWorkspace();
    const backend = await attachProject(workspace, 'backend');
    const frontend = await attachProject(workspace, 'frontend');

    const shared = await workspace.runtime.deliveries.create(workspace.core, {
      name: 'Shared work',
      projectIds: [backend, frontend],
    });
    const backendOnly = await workspace.runtime.deliveries.create(workspace.core, {
      name: 'Backend only',
      projectIds: [backend],
    });
    const frontendOnly = await workspace.runtime.deliveries.create(workspace.core, {
      name: 'Frontend only',
      projectIds: [frontend],
    });

    await workspace.runtime.deliverySelection.use(workspace.core, backend, backendOnly.id);
    expect((await workspace.runtime.deliverySelection.current(workspace.core, backend))?.id).toBe(
      backendOnly.id,
    );
    expect(await workspace.runtime.deliverySelection.current(workspace.core, frontend)).toBeNull();
    expect(await workspace.runtime.deliverySelection.current(workspace.core, null)).toBeNull();

    await expect(
      workspace.runtime.deliverySelection.use(workspace.core, backend, frontendOnly.id),
    ).rejects.toMatchObject({ code: 'DELIVERY_NOT_FOR_PROJECT' });

    await workspace.runtime.deliverySelection.use(workspace.core, null, shared.id);
    expect((await workspace.runtime.deliverySelection.current(workspace.core, null))?.id).toBe(
      shared.id,
    );
    expect((await workspace.runtime.deliverySelection.current(workspace.core, backend))?.id).toBe(
      backendOnly.id,
    );

    await workspace.runtime.deliveries.archive(workspace.core, backendOnly.id);
    expect(await workspace.runtime.deliverySelection.current(workspace.core, backend)).toBeNull();
    expect(
      await workspace.runtime.localContext.getSelection(workspace.core.manifest.id, backend),
    ).toBeNull();

    await workspace.runtime.localContext.setSelection(
      workspace.core.manifest.id,
      backend,
      'missing-delivery',
    );
    expect(await workspace.runtime.deliverySelection.current(workspace.core, backend)).toBeNull();
    expect(
      await workspace.runtime.localContext.getSelection(workspace.core.manifest.id, backend),
    ).toBeNull();
  });

  it('stores one delivery per branch and multiple branches per delivery', async () => {
    const workspace = await createWorkspace();
    const backend = await attachProject(workspace, 'backend');

    const shared = await workspace.runtime.deliveries.create(workspace.core, {
      name: 'Shared work',
      projectIds: [backend],
    });
    const other = await workspace.runtime.deliveries.create(workspace.core, {
      name: 'Other work',
      projectIds: [backend],
    });

    await workspace.runtime.deliverySelection.use(
      workspace.core,
      backend,
      shared.id,
      'feat/shared-a',
    );
    await workspace.runtime.deliverySelection.use(
      workspace.core,
      backend,
      shared.id,
      'feat/shared-b',
    );
    await workspace.runtime.deliverySelection.use(workspace.core, backend, other.id, 'feat/other');

    expect(
      (await workspace.runtime.deliverySelection.current(workspace.core, backend, 'feat/shared-a'))
        ?.id,
    ).toBe(shared.id);
    expect(
      (await workspace.runtime.deliverySelection.current(workspace.core, backend, 'feat/shared-b'))
        ?.id,
    ).toBe(shared.id);
    expect(
      (await workspace.runtime.deliverySelection.current(workspace.core, backend, 'feat/other'))
        ?.id,
    ).toBe(other.id);
    expect(await workspace.runtime.deliverySelection.current(workspace.core, backend)).toBeNull();
    expect(
      await workspace.runtime.deliverySelection.current(workspace.core, backend, 'feat/unbound'),
    ).toBeNull();

    await workspace.runtime.deliverySelection.use(
      workspace.core,
      backend,
      other.id,
      'feat/shared-a',
    );
    expect(
      (await workspace.runtime.deliverySelection.current(workspace.core, backend, 'feat/shared-a'))
        ?.id,
    ).toBe(other.id);
    expect(
      (await workspace.runtime.deliverySelection.current(workspace.core, backend, 'feat/shared-b'))
        ?.id,
    ).toBe(shared.id);
  });
});
