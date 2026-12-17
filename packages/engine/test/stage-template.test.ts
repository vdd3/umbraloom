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
import {
  createUmbraloomRuntime,
  stageTemplatePath,
  stringifyYaml,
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
  return { temp, runtime, core };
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

async function createDelivery(workspace: Workspace, projectId: string) {
  return workspace.runtime.deliveries.create(workspace.core, {
    name: 'Order refunds',
    projectIds: [projectId],
  });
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

function requirementDraft(deliveryId: string): ChangeDraft {
  return {
    title: 'Add refund requirement',
    description: '',
    targets: [
      {
        action: 'add',
        specId: 'req-refunds',
        title: 'Refund requirements',
        kind: 'requirement',
        scope: { type: 'delivery', deliveryId },
        content: 'Refund requirements.',
      },
    ],
    tasks: [],
  };
}

describe('Stage templates', () => {
  it('serves the default stage template without persisting stage status', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);

    const template = await workspace.runtime.stages.get(workspace.core, delivery.id);
    expect(template.schemaVersion).toBe(3);
    expect(template.stages.map((stage) => stage.id)).toEqual([
      'requirements',
      'system-analysis',
      'framework',
      'fill',
      'verify',
    ]);
    expect(template.stages.every((stage) => !('status' in stage))).toBe(true);
    expect(await workspace.core.storage.read(stageTemplatePath(delivery.id))).toBeNull();
  });

  it('allows changing the template at any time, even after specs exist', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);
    await mergeChange(workspace, delivery.id, requirementDraft(delivery.id), 'add-requirement');

    const template = await workspace.runtime.stages.setPlan(workspace.core, delivery.id, {
      schemaVersion: 2,
      stages: [
        {
          id: 'discovery',
          title: 'Discovery',
          description: 'Understand the requirement.',
          specKinds: ['requirement'],
          specKindMode: 'all',
        },
        {
          id: 'delivery',
          title: 'Delivery',
          description: 'Deliver and verify the requirement.',
          specKinds: ['implementation', 'test-case'],
          specKindMode: 'all',
        },
      ],
    });
    expect(template.stages.map((stage) => stage.id)).toEqual(['discovery', 'delivery']);

    const events = await workspace.runtime.events.list(workspace.core, {
      type: 'stage.plan-set',
    });
    expect(events).toHaveLength(1);
    expect(events[0]?.payload).toEqual({ stageIds: ['discovery', 'delivery'] });
  });

  it('reads legacy stage workflows as templates and ignores their statuses', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);
    await workspace.core.storage.write(
      stageTemplatePath(delivery.id),
      stringifyYaml({
        schemaVersion: 2,
        deliveryId: delivery.id,
        stages: [
          {
            id: 'requirements',
            title: 'Requirements',
            description: 'Legacy status is ignored.',
            specKinds: ['requirement'],
            specKindMode: 'all',
            status: 'done',
          },
          {
            id: 'delivery',
            title: 'Delivery',
            description: 'Legacy status is ignored.',
            specKinds: ['implementation'],
            specKindMode: 'all',
            status: 'active',
          },
        ],
      }),
    );

    const template = await workspace.runtime.stages.get(workspace.core, delivery.id);
    expect(template.schemaVersion).toBe(3);
    expect(template.stages.map((stage) => stage.id)).toEqual(['requirements', 'delivery']);
    expect(template.stages.every((stage) => !('status' in stage))).toBe(true);
  });

  it('rejects a malformed persisted stage template', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);
    await workspace.core.storage.write(
      stageTemplatePath(delivery.id),
      'schemaVersion: 3\ndeliveryId: order-refunds\nstages: []\n',
    );

    await expect(workspace.runtime.stages.get(workspace.core, delivery.id)).rejects.toMatchObject({
      code: 'STAGE_INVALID',
    });
  });
});
