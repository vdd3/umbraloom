/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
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

interface SyncFixture {
  temp: TempDirectory;
  remoteRuntime: UmbraloomRuntime;
  localRuntime: UmbraloomRuntime;
  remoteHome: string;
  localHome: string;
  remoteCore: CoreHandle;
  remotePath: string;
}

async function createSyncFixture(): Promise<SyncFixture> {
  const temp = await createTempDirectory();
  directories.push(temp);
  const remoteHome = join(temp.path, 'remote-home');
  const localHome = join(temp.path, 'local-home');
  const remotePath = join(temp.path, 'team-core');
  const clock = new FakeClock(new Date('2026-03-01T10:00:00.000Z'));
  const options = {
    clock,
    lockOptions: { timeoutMs: 1000, retryDelayMs: 10 },
  };
  const remoteRuntime = createUmbraloomRuntime({
    ...options,
    home: remoteHome,
    ids: new SequentialIdGenerator('remote'),
  });
  const localRuntime = createUmbraloomRuntime({
    ...options,
    home: localHome,
    ids: new SequentialIdGenerator('local'),
  });
  const remoteCore = await remoteRuntime.coreRegistry.initCore({
    name: 'Team Core',
    type: 'team',
    id: 'team',
    location: remotePath,
  });
  return {
    temp,
    remoteRuntime,
    localRuntime,
    remoteHome,
    localHome,
    remoteCore,
    remotePath,
  };
}

async function cloneTeam(fixture: SyncFixture): Promise<CoreHandle> {
  const cloned = await fixture.localRuntime.coreSync.clone({
    remote: fixture.remotePath,
    transport: 'folder',
  });
  return cloned.core;
}

describe('Core synchronization', () => {
  it('clones a Core replica, pulls remote records, and pushes local records', async () => {
    const fixture = await createSyncFixture();
    const initial = await fixture.remoteRuntime.knowledge.add(fixture.remoteCore, {
      kind: 'note',
      title: 'Initial policy',
      content: 'Initial content.',
    });

    const localCore = await cloneTeam(fixture);
    expect(localCore.manifest.id).toBe('team');
    expect(localCore.registration.location).toBe(join(fixture.localHome, 'cores', 'team'));
    expect((await fixture.localRuntime.coreSync.status('team'))?.origin).toEqual({
      transport: 'folder',
      location: fixture.remotePath,
    });
    expect(await fixture.localRuntime.knowledge.get(localCore, initial.id)).toMatchObject({
      title: 'Initial policy',
    });

    const remoteEntry = await fixture.remoteRuntime.knowledge.add(fixture.remoteCore, {
      kind: 'decision',
      title: 'Remote decision',
      content: 'Chosen remotely.',
    });
    const pull = await fixture.localRuntime.coreSync.sync('team');
    expect(pull).toMatchObject({ status: 'synced', mode: 'both', pushed: 0 });
    expect(await fixture.localRuntime.knowledge.get(localCore, remoteEntry.id)).toMatchObject({
      title: 'Remote decision',
    });

    const localEntry = await fixture.localRuntime.knowledge.add(localCore, {
      kind: 'note',
      title: 'Local decision',
      content: 'Chosen locally.',
    });
    const push = await fixture.localRuntime.coreSync.sync('team');
    expect(push).toMatchObject({ status: 'synced', mode: 'both', pulled: 0 });
    expect(
      await fixture.remoteRuntime.knowledge.get(fixture.remoteCore, localEntry.id),
    ).toMatchObject({ title: 'Local decision' });
  });

  it('supports directional refresh and push without mixing the other side', async () => {
    const fixture = await createSyncFixture();
    await cloneTeam(fixture);

    const remoteEntry = await fixture.remoteRuntime.knowledge.add(fixture.remoteCore, {
      kind: 'note',
      title: 'Remote only',
      content: 'Remote change.',
    });
    const localCore = await fixture.localRuntime.coreRegistry.resolveCoreById('team');
    const localEntry = await fixture.localRuntime.knowledge.add(localCore, {
      kind: 'note',
      title: 'Local only',
      content: 'Local change.',
    });

    const refresh = await fixture.localRuntime.coreSync.sync('team', 'pull');
    expect(refresh).toMatchObject({ status: 'synced', mode: 'pull', pushed: 0 });
    expect(await fixture.localRuntime.knowledge.get(localCore, remoteEntry.id)).toMatchObject({
      title: 'Remote only',
    });
    await expect(
      fixture.remoteRuntime.knowledge.get(fixture.remoteCore, localEntry.id),
    ).rejects.toMatchObject({ code: 'KNOWLEDGE_NOT_FOUND' });

    const push = await fixture.localRuntime.coreSync.sync('team', 'push');
    expect(push).toMatchObject({ status: 'synced', mode: 'push', pulled: 0 });
    expect(
      await fixture.remoteRuntime.knowledge.get(fixture.remoteCore, localEntry.id),
    ).toMatchObject({ title: 'Local only' });
    expect(
      await fixture.remoteRuntime.knowledge.get(fixture.remoteCore, remoteEntry.id),
    ).toMatchObject({
      title: 'Remote only',
    });
  });

  it('opens a conflict workspace and continues after host resolution', async () => {
    const fixture = await createSyncFixture();
    const entry = await fixture.remoteRuntime.knowledge.add(fixture.remoteCore, {
      kind: 'decision',
      title: 'Conflicting decision',
      content: 'Base content.',
    });
    const localCore = await cloneTeam(fixture);
    await fixture.remoteRuntime.knowledge.setStatus(fixture.remoteCore, entry.id, 'confirmed');
    await fixture.localRuntime.knowledge.setStatus(localCore, entry.id, 'superseded');

    const result = await fixture.localRuntime.coreSync.sync('team');
    expect(result.status).toBe('conflicts');
    if (result.status !== 'conflicts') {
      throw new Error('Expected conflicts.');
    }
    const knowledgePath = `knowledge/${entry.id}.yaml`;
    expect(result.conflictPaths).toContain(knowledgePath);
    expect(result.conflictPaths).not.toContain('events/event-log.jsonl');

    const conflictFile = join(result.workspace, knowledgePath);
    expect(await readFile(conflictFile, 'utf8')).toContain('<<<<<<< local');
    await expect(fixture.localRuntime.coreSync.sync('team')).rejects.toMatchObject({
      code: 'CORE_SYNC_PENDING',
    });
    await expect(fixture.localRuntime.coreSync.continueSync('team')).rejects.toMatchObject({
      code: 'CORE_SYNC_CONFLICT',
    });

    const localContent = await readFile(
      join(localCore.registration.location, 'knowledge', `${entry.id}.yaml`),
      'utf8',
    );
    await writeFile(conflictFile, localContent, 'utf8');
    const continued = await fixture.localRuntime.coreSync.continueSync('team');
    expect(continued).toMatchObject({ status: 'synced', mode: 'both' });
    expect((await fixture.localRuntime.knowledge.get(localCore, entry.id)).status).toBe(
      'superseded',
    );
    expect((await fixture.remoteRuntime.knowledge.get(fixture.remoteCore, entry.id)).status).toBe(
      'superseded',
    );
    expect((await fixture.localRuntime.coreSync.status('team'))?.pendingConflict).toBeNull();
  });

  it('continues a pull-direction conflict using the recorded direction', async () => {
    const fixture = await createSyncFixture();
    const entry = await fixture.remoteRuntime.knowledge.add(fixture.remoteCore, {
      kind: 'decision',
      title: 'Pull conflict',
      content: 'Base content.',
    });
    const localCore = await cloneTeam(fixture);
    await fixture.remoteRuntime.knowledge.setStatus(fixture.remoteCore, entry.id, 'confirmed');
    await fixture.localRuntime.knowledge.setStatus(localCore, entry.id, 'superseded');

    const conflict = await fixture.localRuntime.coreSync.sync('team', 'pull');
    expect(conflict).toMatchObject({ status: 'conflicts', mode: 'pull' });
    if (conflict.status !== 'conflicts') {
      throw new Error('Expected conflicts.');
    }
    const remoteContent = await readFile(
      join(fixture.remotePath, 'knowledge', `${entry.id}.yaml`),
      'utf8',
    );
    await writeFile(
      join(conflict.workspace, 'knowledge', `${entry.id}.yaml`),
      remoteContent,
      'utf8',
    );

    const continued = await fixture.localRuntime.coreSync.continueSync('team');
    expect(continued).toMatchObject({ status: 'synced', mode: 'pull' });
    expect((await fixture.localRuntime.knowledge.get(localCore, entry.id)).status).toBe(
      'confirmed',
    );
    expect((await fixture.remoteRuntime.knowledge.get(fixture.remoteCore, entry.id)).status).toBe(
      'confirmed',
    );
  });

  it('aborts a pending conflict without changing either Core', async () => {
    const fixture = await createSyncFixture();
    const entry = await fixture.remoteRuntime.knowledge.add(fixture.remoteCore, {
      kind: 'decision',
      title: 'Conflict to abort',
      content: 'Base content.',
    });
    const localCore = await cloneTeam(fixture);
    await fixture.remoteRuntime.knowledge.setStatus(fixture.remoteCore, entry.id, 'confirmed');
    await fixture.localRuntime.knowledge.setStatus(localCore, entry.id, 'superseded');

    const result = await fixture.localRuntime.coreSync.sync('team');
    expect(result.status).toBe('conflicts');
    if (result.status !== 'conflicts') {
      throw new Error('Expected conflicts.');
    }
    expect(await fixture.localRuntime.coreSync.abortSync('team')).toBe(true);
    expect((await fixture.localRuntime.coreSync.status('team'))?.pendingConflict).toBeNull();
    expect(await fixture.localRuntime.coreSync.abortSync('team')).toBe(false);
  });

  it('rejects sync on a Core without a remote origin', async () => {
    const fixture = await createSyncFixture();
    const home = join(fixture.temp.path, 'standalone-home');
    const standaloneRuntime = createUmbraloomRuntime({
      home,
      clock: new FakeClock(new Date('2026-03-01T10:00:00.000Z')),
      lockOptions: { timeoutMs: 1000, retryDelayMs: 10 },
    });
    await standaloneRuntime.coreRegistry.initCore({
      name: 'Standalone',
      type: 'personal',
      id: 'standalone',
      location: join(home, 'cores', 'standalone'),
    });
    await mkdir(join(fixture.temp.path, 'project'));
    await expect(standaloneRuntime.coreSync.sync('standalone')).rejects.toMatchObject({
      code: 'CORE_SYNC_NOT_LINKED',
    });
  });
});
