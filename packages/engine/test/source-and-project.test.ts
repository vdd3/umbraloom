/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FakeClock,
  SequentialIdGenerator,
  createTempDirectory,
  type TempDirectory,
} from '@umbraloom/test-kit';
import {
  createUmbraloomRuntime,
  type ChangeDraft,
  type CoreHandle,
  type UmbraloomRuntime,
} from '../src';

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
  return { temp, runtime, core, clock };
}

async function attachProject(workspace: Workspace, name: string): Promise<string> {
  const projectPath = join(workspace.temp.path, name);
  await mkdir(projectPath);
  const attachment = await workspace.runtime.projectRegistry.attachProject({
    projectPath,
    coreRef: workspace.core.manifest.id,
  });
  return attachment.project.id;
}

async function createDelivery(workspace: Workspace, projectIds: readonly string[]) {
  return workspace.runtime.deliveries.create(workspace.core, {
    name: 'Order refunds',
    projectIds,
  });
}

function deliverySpec(
  specId: string,
  title: string,
  kind: string,
  content: string,
): ChangeDraft['targets'][number] {
  return {
    action: 'add',
    specId,
    title,
    kind,
    scope: { type: 'delivery', deliveryId: 'order-refunds' },
    content,
  };
}

async function mergeChange(
  workspace: Workspace,
  deliveryId: string,
  draft: ChangeDraft,
  id: string,
): Promise<void> {
  const created = await workspace.runtime.changes.create(workspace.core, {
    deliveryId,
    draft,
    id,
  });
  await workspace.runtime.changes.apply(workspace.core, created.id);
  await workspace.runtime.changes.verify(workspace.core, created.id);
}

function stageSpecs(): ChangeDraft {
  return {
    title: 'Add delivery stage specs',
    description: '',
    targets: [
      deliverySpec('req-refunds', 'Refund requirements', 'requirement', 'Refund requirements.'),
      deliverySpec(
        'system-refunds',
        'Refund system analysis',
        'system-analysis',
        'Refund system analysis.',
      ),
      deliverySpec('framework-refunds', 'Refund framework', 'framework', 'Refund framework.'),
      deliverySpec('fill-refunds', 'Refund fill', 'implementation', 'Refund fill.'),
      deliverySpec(
        'test-refunds',
        'Refund test analysis',
        'test-analysis',
        'Refund test analysis.',
      ),
    ],
    tasks: [],
  };
}

describe('Sources and project onboarding', () => {
  it('stores source links, metadata, snapshots, and local imports', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, [projectId]);

    const source = await workspace.runtime.sources.create(workspace.core, {
      id: 'refund-brief',
      title: 'Refund brief',
      kind: 'document',
      provider: 'yuque',
      locator: 'https://yuque.example/teams/product/docs/refund-brief',
      accessHint: 'Use the Yuque MCP server to read the document.',
      scope: { type: 'delivery', deliveryId: delivery.id },
      metadata: { owner: 'product' },
    });
    expect(source.currentVersion).toBe(0);
    expect(source.accessHint).toContain('Yuque MCP');
    expect(
      (await workspace.runtime.sources.listForDelivery(workspace.core, delivery.id)).map(
        (item) => item.id,
      ),
    ).toContain('refund-brief');
    expect(
      (
        await workspace.runtime.traces.list(workspace.core, {
          from: { kind: 'source', id: 'refund-brief' },
        })
      ).map((link) => `${link.relation}:${link.to.kind}:${link.to.id}`),
    ).toContain(`scoped-to:delivery:${delivery.id}`);

    const first = await workspace.runtime.sources.capture(workspace.core, source.id, {
      content: '# Refund brief\\nCustomers can request a refund.',
      metadata: { locale: 'en' },
    });
    const second = await workspace.runtime.sources.capture(workspace.core, source.id, {
      content: '# Refund brief\\nCustomers can request a refund within 30 days.',
    });
    expect(first.version).toBe(1);
    expect(second.version).toBe(2);
    expect(second.contentHash).not.toBe(first.contentHash);
    expect(
      (await workspace.runtime.sources.getSnapshot(workspace.core, source.id, 1))?.content,
    ).toContain('Customers can request a refund.');
    expect(await workspace.runtime.sources.listSnapshots(workspace.core, source.id)).toHaveLength(
      2,
    );

    const events = await workspace.runtime.events.list(workspace.core, {
      deliveryId: delivery.id,
      type: 'source.snapshot-created',
    });
    expect(events).toHaveLength(2);
    expect(events[1]?.payload).toMatchObject({ sourceId: source.id, version: 2 });

    const importRoot = join(workspace.temp.path, 'local-docs');
    await mkdir(join(importRoot, 'nested'), { recursive: true });
    await writeFile(join(importRoot, 'one.md'), '# One\\nFirst document.');
    await writeFile(join(importRoot, 'nested', 'two.txt'), 'Second document.');
    const imported = await workspace.runtime.sourceImport.importPath(workspace.core, {
      path: importRoot,
      scope: { type: 'project', projectId },
      kind: 'document',
      provider: 'local',
    });
    expect(imported).toMatchObject({ files: 2, created: 2, updated: 0, unchanged: 0 });
    const projectSources = await workspace.runtime.sources.list(workspace.core, {
      projectId,
      provider: 'local',
    });
    expect(projectSources).toHaveLength(2);
    expect(projectSources.every((item) => item.currentVersion === 1)).toBe(true);

    const unchanged = await workspace.runtime.sourceImport.importPath(workspace.core, {
      path: importRoot,
      scope: { type: 'project', projectId },
      kind: 'document',
      provider: 'local',
    });
    expect(unchanged).toMatchObject({ files: 2, created: 0, updated: 0, unchanged: 2 });

    await writeFile(join(importRoot, 'one.md'), '# One\\nFirst document, revised.');
    const updated = await workspace.runtime.sourceImport.importPath(workspace.core, {
      path: importRoot,
      scope: { type: 'project', projectId },
      kind: 'document',
      provider: 'local',
    });
    expect(updated).toMatchObject({ files: 2, created: 0, updated: 1, unchanged: 1 });
  });

  it('generates project onboarding tasks and archives only completed deliveries', async () => {
    const workspace = await createWorkspace();
    const backendId = await attachProject(workspace, 'backend');
    const frontendId = await attachProject(workspace, 'frontend');
    const delivery = await createDelivery(workspace, [backendId]);

    await mergeChange(workspace, delivery.id, stageSpecs(), 'add-stage-specs');
    await workspace.runtime.stages.next(workspace.core, delivery.id);
    await workspace.runtime.stages.next(workspace.core, delivery.id);

    const added = await workspace.runtime.deliveryLifecycle.addProject(
      workspace.core,
      delivery.id,
      frontendId,
    );
    expect(added.delivery.projectIds).toEqual([backendId, frontendId]);
    expect(added.tasks.map((task) => [task.stageId, task.specKinds, task.specKindMode])).toEqual([
      ['requirements', ['requirement'], 'all'],
      ['system-analysis', ['system-analysis'], 'all'],
      ['framework', ['framework'], 'all'],
    ]);
    expect(added.tasks.every((task) => task.kind === 'project-onboarding')).toBe(true);
    expect(added.tasks.every((task) => task.status === 'open')).toBe(true);

    const duplicate = await workspace.runtime.deliveryLifecycle.addProject(
      workspace.core,
      delivery.id,
      frontendId,
    );
    expect(duplicate.tasks).toEqual([]);
    expect(
      (
        await workspace.runtime.tasks.list(workspace.core, {
          deliveryId: delivery.id,
          status: 'open',
        })
      ).length,
    ).toBe(3);

    await expect(
      workspace.runtime.deliveryLifecycle.archive(workspace.core, delivery.id),
    ).rejects.toMatchObject({ code: 'DELIVERY_INCOMPLETE' });

    for (let index = 0; index < 3; index += 1) {
      await workspace.runtime.stages.next(workspace.core, delivery.id);
    }
    await expect(
      workspace.runtime.deliveryLifecycle.archive(workspace.core, delivery.id),
    ).rejects.toMatchObject({ code: 'DELIVERY_INCOMPLETE' });

    for (const task of added.tasks) {
      await workspace.runtime.tasks.complete(workspace.core, task.id);
    }
    const archived = await workspace.runtime.deliveryLifecycle.archive(
      workspace.core,
      delivery.id,
      'Completed refund delivery.',
    );
    expect(archived.status).toBe('archived');
    expect(archived.archiveNote).toBe('Completed refund delivery.');
    await expect(
      workspace.runtime.deliveryLifecycle.addProject(workspace.core, delivery.id, backendId),
    ).rejects.toMatchObject({ code: 'DELIVERY_NOT_ACTIVE' });

    const onboarded = await workspace.runtime.events.list(workspace.core, {
      deliveryId: delivery.id,
      type: 'delivery.project-onboarded',
    });
    expect(onboarded).toHaveLength(1);
    expect(onboarded[0]?.payload).toMatchObject({
      projectId: frontendId,
      stageId: 'framework',
      taskIds: added.tasks.map((task) => task.id),
    });
  });
});
