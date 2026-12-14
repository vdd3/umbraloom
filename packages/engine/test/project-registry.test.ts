/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FakeClock, createTempDirectory, type TempDirectory } from '@umbraloom/test-kit';
import {
  FileProjectPointerStore,
  FolderStorageProvider,
  createUmbraloomRuntime,
  type CoreHandle,
  type UmbraloomRuntime,
} from '../src';

const directories: TempDirectory[] = [];

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

async function createWorkspace(): Promise<{
  temp: TempDirectory;
  home: string;
  runtime: UmbraloomRuntime;
  core: CoreHandle;
  coreLocation: string;
}> {
  const temp = await createTempDirectory();
  directories.push(temp);
  const home = join(temp.path, 'home');
  const coreLocation = join(home, 'cores', 'personal');
  const clock = new FakeClock(new Date('2026-02-03T04:05:06.000Z'));
  const runtime = createUmbraloomRuntime({
    home,
    clock,
    lockOptions: { timeoutMs: 100, retryDelayMs: 10 },
  });
  const core = await runtime.coreRegistry.initCore({
    name: 'Personal',
    type: 'personal',
    id: 'personal',
    location: coreLocation,
  });
  return { temp, home, runtime, core, coreLocation };
}

describe('ProjectRegistry', () => {
  it('attaches projects, resolves them through parent directories, and detaches pointers', async () => {
    const { temp, coreLocation, runtime } = await createWorkspace();
    const projectA = join(temp.path, 'project-a');
    const projectB = join(temp.path, 'project-b');
    await mkdir(projectA);
    await mkdir(projectB);

    const attachA = await runtime.projectRegistry.attachProject({ projectPath: projectA });
    const attachB = await runtime.projectRegistry.attachProject({ projectPath: projectB });

    expect(attachA.project).toMatchObject({ id: 'project-a', name: 'project-a' });
    expect(attachB.project).toMatchObject({ id: 'project-b', name: 'project-b' });
    expect(attachA.pointer).toEqual({
      schemaVersion: 1,
      coreId: 'personal',
      projectId: 'project-a',
    });

    const storedPointer = await new FileProjectPointerStore().read(projectA);
    expect(storedPointer).toEqual(attachA.pointer);
    expect(
      await new FolderStorageProvider(coreLocation).read('projects/project-a/project.yaml'),
    ).toContain('id: project-a');

    const nested = join(projectA, 'src', 'nested');
    await mkdir(nested, { recursive: true });
    const resolved = await runtime.projectRegistry.resolveProject(nested);
    expect(resolved.projectPath).toBe(projectA);
    expect(resolved.project.id).toBe('project-a');

    const listed = await runtime.projectRegistry.listProjects({ projectPath: nested });
    expect(listed.core.manifest.id).toBe('personal');
    expect(listed.projects.map((project) => project.id)).toEqual(['project-a', 'project-b']);

    await expect(
      runtime.projectRegistry.attachProject({ projectPath: projectA }),
    ).rejects.toMatchObject({ code: 'PROJECT_ALREADY_ATTACHED' });

    await runtime.projectRegistry.detachProject(projectA);
    expect(await new FileProjectPointerStore().read(projectA)).toBeNull();
    await expect(runtime.projectRegistry.resolveProject(projectA)).rejects.toMatchObject({
      code: 'PROJECT_NOT_ATTACHED',
    });
    expect(
      (await runtime.projectRegistry.listProjects({ projectPath: projectB })).projects,
    ).toHaveLength(2);
  });

  it('resolves projects through their pointers even when the default Core differs', async () => {
    const { temp, runtime } = await createWorkspace();
    const teamLocation = join(temp.path, 'team-core');
    await runtime.coreRegistry.initCore({
      name: 'Acme',
      type: 'team',
      id: 'acme',
      location: teamLocation,
    });

    const projectA = join(temp.path, 'project-a');
    const projectB = join(temp.path, 'project-b');
    await mkdir(projectA);
    await mkdir(projectB);
    await runtime.projectRegistry.attachProject({ projectPath: projectA, coreRef: 'personal' });
    await runtime.projectRegistry.attachProject({ projectPath: projectB, coreRef: 'acme' });

    await runtime.coreRegistry.useCore('acme');

    const resolvedA = await runtime.projectRegistry.resolveProject(projectA);
    expect(resolvedA.core.manifest.id).toBe('personal');

    const listedB = await runtime.projectRegistry.listProjects({ projectPath: projectB });
    expect(listedB.core.manifest.id).toBe('acme');
    expect(listedB.projects.map((project) => project.id)).toEqual(['project-b']);
  });

  it('adds a numeric suffix when two projects have the same name', async () => {
    const { temp, runtime } = await createWorkspace();
    const projectOne = join(temp.path, 'one', 'service');
    const projectTwo = join(temp.path, 'two', 'service');
    await mkdir(projectOne, { recursive: true });
    await mkdir(projectTwo, { recursive: true });

    const first = await runtime.projectRegistry.attachProject({ projectPath: projectOne });
    const second = await runtime.projectRegistry.attachProject({ projectPath: projectTwo });

    expect(first.project.id).toBe('service');
    expect(second.project.id).toBe('service-2');
  });

  it('fails with a lock timeout while the project registry lock is held', async () => {
    const { temp, runtime } = await createWorkspace();
    const project = join(temp.path, 'service');
    await mkdir(project);

    let lockTimedOut = false;
    await runtime.coreRegistry.resolveCore('personal').then((core) =>
      core.locks.withLock('projects', async () => {
        try {
          await runtime.projectRegistry.attachProject({ projectPath: project });
        } catch (error) {
          lockTimedOut = (error as { code?: string }).code === 'LOCK_TIMEOUT';
        }
      }),
    );

    expect(lockTimedOut).toBe(true);
  });

  it('can rebuild a lost local index by joining the Core again', async () => {
    const { temp, home, runtime, coreLocation } = await createWorkspace();
    const project = join(temp.path, 'service');
    await mkdir(project);
    await runtime.projectRegistry.attachProject({ projectPath: project });

    await rm(join(home, 'index.yaml'));

    await expect(runtime.projectRegistry.resolveProject(project)).rejects.toMatchObject({
      code: 'CORE_NOT_FOUND',
    });

    await runtime.coreRegistry.joinCore(coreLocation);

    const resolved = await runtime.projectRegistry.resolveProject(project);
    expect(resolved.project.id).toBe('service');
    expect(resolved.core.manifest.id).toBe('personal');
  });
});
