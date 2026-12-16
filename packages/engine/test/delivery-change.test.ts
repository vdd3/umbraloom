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
  changePath,
  createUmbraloomRuntime,
  diagnoseChangePlan,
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
  home: string;
  runtime: UmbraloomRuntime;
  core: CoreHandle;
  clock: FakeClock;
}

interface TestProject {
  id: string;
  path: string;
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
  return { temp, home, runtime, core, clock };
}

async function attachProject(workspace: Workspace, directoryName: string): Promise<TestProject> {
  const projectPath = join(workspace.temp.path, directoryName);
  await mkdir(projectPath);
  const attachment = await workspace.runtime.projectRegistry.attachProject({
    projectPath,
    coreRef: workspace.core.manifest.id,
  });
  return { id: attachment.project.id, path: projectPath };
}

async function createDelivery(workspace: Workspace, projectIds: readonly string[]) {
  return workspace.runtime.deliveries.create(workspace.core, {
    name: 'Order refunds',
    projectIds,
  });
}

function addSpec(content: string): ChangeDraft['targets'][number] {
  return {
    action: 'add',
    specId: 'req-refunds',
    title: 'Refund requirements',
    kind: 'requirement',
    scope: { type: 'delivery', deliveryId: 'order-refunds' },
    content,
  };
}

describe('Delivery, spec, and change lifecycle', () => {
  it('delivers a change across two projects and exposes events and traces', async () => {
    const workspace = await createWorkspace();
    const backend = await attachProject(workspace, 'backend');
    const frontend = await attachProject(workspace, 'frontend');
    const delivery = await createDelivery(workspace, [backend.id, frontend.id]);

    const draft: ChangeDraft = {
      title: 'Add refund specs',
      description: 'Initial refund specification set.',
      targets: [
        addSpec('Customers can request a refund.'),
        {
          action: 'add',
          specId: 'backend-contract',
          title: 'Backend refund contract',
          kind: 'requirement',
          scope: { type: 'project', projectId: backend.id },
          content: 'Refund API contract.',
        },
        {
          action: 'add',
          specId: 'frontend-flow',
          title: 'Frontend refund flow',
          kind: 'requirement',
          scope: { type: 'project', projectId: frontend.id },
          content: 'Refund screen flow.',
        },
      ],
      tasks: [
        {
          id: 'task-backend',
          title: 'Implement refund API',
          projectId: backend.id,
          status: 'todo',
          specIds: ['backend-contract'],
          evidence: ['test:pnpm test'],
        },
      ],
    };

    const change = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      draft,
    });

    expect(change).toMatchObject({
      id: 'add-refund-specs',
      deliveryId: delivery.id,
      status: 'proposed',
      title: 'Add refund specs',
      description: 'Initial refund specification set.',
    });
    expect(change.tasks).toHaveLength(1);
    expect(change.tasks[0]?.evidence).toEqual(['test:pnpm test']);
    expect(await workspace.runtime.specs.list(workspace.core)).toHaveLength(0);
    expect(
      (await workspace.runtime.events.list(workspace.core, { changeId: change.id })).map(
        (event) => event.type,
      ),
    ).toEqual(['change.created']);

    await expect(workspace.runtime.changes.verify(workspace.core, change.id)).rejects.toMatchObject(
      {
        code: 'CHANGE_INVALID_STATE',
      },
    );

    const applied = await workspace.runtime.changes.apply(workspace.core, change.id);
    expect(applied.status).toBe('applied');
    expect(applied.appliedAt).toBe(applied.updatedAt);

    const verified = await workspace.runtime.changes.verify(workspace.core, change.id);
    expect(verified.status).toBe('merged');
    expect(verified.verifiedAt).not.toBeNull();
    expect(verified.mergedAt).toBe(verified.updatedAt);

    const specs = await workspace.runtime.specs.list(workspace.core);
    expect(specs.map((spec) => spec.id)).toEqual([
      'backend-contract',
      'frontend-flow',
      'req-refunds',
    ]);

    const sharedSpec = await workspace.runtime.specs.get(workspace.core, 'req-refunds');
    expect(sharedSpec.version).toMatchObject({
      version: 1,
      content: 'Customers can request a refund.',
      changeId: change.id,
      scope: { type: 'delivery', deliveryId: delivery.id },
    });

    const events = await workspace.runtime.events.list(workspace.core, {
      deliveryId: delivery.id,
    });
    const eventTypes = events.map((event) => event.type);
    expect(eventTypes).toEqual(
      expect.arrayContaining([
        'delivery.created',
        'change.created',
        'change.applied',
        'change.verified',
        'change.merged',
        'spec.version.created',
      ]),
    );
    expect(events.filter((event) => event.type === 'spec.version.created')).toHaveLength(3);

    const changeLinks = await workspace.runtime.traces.list(workspace.core, {
      from: { kind: 'change', id: change.id },
    });
    expect(changeLinks.map((link) => `${link.relation}:${link.to.kind}:${link.to.id}`)).toEqual(
      expect.arrayContaining([
        'belongs-to:delivery:order-refunds',
        'changes:spec:req-refunds',
        'changes:spec:backend-contract',
        'changes:spec:frontend-flow',
      ]),
    );
    const specLinks = await workspace.runtime.traces.list(workspace.core, {
      from: { kind: 'spec', id: 'backend-contract' },
    });
    expect(specLinks.map((link) => `${link.relation}:${link.to.kind}:${link.to.id}`)).toContain(
      'scoped-to:project:backend',
    );

    const reloaded = createUmbraloomRuntime({
      home: workspace.home,
      clock: workspace.clock,
      ids: new SequentialIdGenerator(),
    });
    const reloadedCore = await reloaded.coreRegistry.resolveCore('personal');
    expect((await reloaded.changes.get(reloadedCore, change.id)).status).toBe('merged');
    expect((await reloaded.specs.get(reloadedCore, 'req-refunds')).version.content).toBe(
      'Customers can request a refund.',
    );
  });

  it('versions an updated spec and rejects changes based on stale versions', async () => {
    const workspace = await createWorkspace();
    const backend = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, [backend.id]);

    const first = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      draft: {
        title: 'Add refund requirement',
        description: '',
        targets: [addSpec('Refund requirement v1.')],
        tasks: [],
      },
    });
    await workspace.runtime.changes.apply(workspace.core, first.id);
    await workspace.runtime.changes.verify(workspace.core, first.id);

    const updateA = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      draft: {
        title: 'Refine refund requirement',
        description: '',
        targets: [
          {
            action: 'update',
            specId: 'req-refunds',
            baseVersion: 1,
            content: 'Refund requirement v2.',
          },
        ],
        tasks: [],
      },
    });
    const updateB = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      draft: {
        title: 'Refine refund requirement again',
        description: '',
        targets: [
          {
            action: 'update',
            specId: 'req-refunds',
            baseVersion: 1,
            content: 'Refund requirement v3.',
          },
        ],
        tasks: [],
      },
    });

    for (const change of [updateA, updateB]) {
      await workspace.runtime.changes.apply(workspace.core, change.id);
    }
    await workspace.runtime.changes.verify(workspace.core, updateA.id);
    await expect(
      workspace.runtime.changes.verify(workspace.core, updateB.id),
    ).rejects.toMatchObject({ code: 'SPEC_VERSION_CONFLICT' });

    const current = await workspace.runtime.specs.get(workspace.core, 'req-refunds');
    expect(current.meta.currentVersion).toBe(2);
    expect(current.version.content).toBe('Refund requirement v2.');
    expect(
      (await workspace.runtime.specs.get(workspace.core, 'req-refunds', 1)).version.content,
    ).toBe('Refund requirement v1.');

    await expect(
      workspace.runtime.changes.create(workspace.core, {
        deliveryId: delivery.id,
        draft: {
          title: 'Stale change',
          description: '',
          targets: [
            {
              action: 'update',
              specId: 'req-refunds',
              baseVersion: 1,
              content: 'This target is stale.',
            },
          ],
          tasks: [],
        },
      }),
    ).rejects.toMatchObject({ code: 'SPEC_VERSION_CONFLICT' });
  });

  it('verifies the current change content without an approval gate', async () => {
    const workspace = await createWorkspace();
    const backend = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, [backend.id]);

    const change = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      draft: {
        title: 'Current content check',
        description: '',
        targets: [addSpec('Current content v1.')],
        tasks: [],
      },
    });

    const path = changePath(change.id);
    const original = await workspace.core.storage.read(path);
    expect(original).not.toBeNull();
    const tampered = original!.replace('Current content v1.', 'Current content edited.');
    expect(tampered).not.toBe(original);
    await workspace.core.storage.write(path, tampered);

    await workspace.runtime.changes.apply(workspace.core, change.id);
    await workspace.runtime.changes.verify(workspace.core, change.id);

    expect((await workspace.runtime.specs.get(workspace.core, 'req-refunds')).version.content).toBe(
      'Current content edited.',
    );
  });

  it('revises targets and tasks while active and rejects revision after merge', async () => {
    const workspace = await createWorkspace();
    const backend = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, [backend.id]);

    const change = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      draft: {
        title: 'Refund requirement',
        description: '',
        targets: [addSpec('Refund requirement v1.')],
        tasks: [],
      },
    });
    await workspace.runtime.changes.apply(workspace.core, change.id);

    const withPlan = await workspace.runtime.changes.revise(workspace.core, change.id, {
      tasks: [
        {
          id: 'task-plan',
          title: 'Implement refund window',
          projectId: backend.id,
          status: 'todo',
          specIds: ['req-refunds'],
          evidence: [],
        },
      ],
    });
    expect(withPlan.status).toBe('applied');
    expect(withPlan.tasks).toHaveLength(1);
    expect(diagnoseChangePlan(withPlan).warnings).toContain('1 task(s) are not done.');

    const revisedTargets = await workspace.runtime.changes.revise(workspace.core, change.id, {
      targets: [addSpec('Refund requirement v2.')],
    });
    expect(revisedTargets.targets[0]).toMatchObject({ content: 'Refund requirement v2.' });

    await workspace.runtime.changes.revise(workspace.core, change.id, {
      tasks: [
        {
          id: 'task-plan',
          title: 'Implement refund window',
          projectId: backend.id,
          status: 'done',
          specIds: ['req-refunds'],
          evidence: ['test:refund-window'],
        },
      ],
    });
    expect(
      diagnoseChangePlan(await workspace.runtime.changes.get(workspace.core, change.id)).warnings,
    ).toEqual([]);

    const verified = await workspace.runtime.changes.verify(workspace.core, change.id);
    expect(verified.status).toBe('merged');
    expect((await workspace.runtime.specs.get(workspace.core, 'req-refunds')).version.content).toBe(
      'Refund requirement v2.',
    );
    await expect(
      workspace.runtime.changes.revise(workspace.core, change.id, { tasks: [] }),
    ).rejects.toMatchObject({ code: 'CHANGE_INVALID_STATE' });
    expect(
      (
        await workspace.runtime.events.list(workspace.core, {
          changeId: change.id,
          type: 'change.revised',
        })
      ).length,
    ).toBe(3);
  });

  it('does not block verification on incomplete plan diagnostics', async () => {
    const workspace = await createWorkspace();
    const backend = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, [backend.id]);

    const change = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      draft: {
        title: 'Refund requirement',
        description: '',
        targets: [addSpec('Refund requirement.')],
        tasks: [],
      },
    });
    const diagnostics = diagnoseChangePlan(change);
    expect(diagnostics.warnings).toContain('No implementation tasks are planned.');
    await workspace.runtime.changes.apply(workspace.core, change.id);
    const verified = await workspace.runtime.changes.verify(workspace.core, change.id);
    expect(verified.status).toBe('merged');
  });

  it('rejects targets outside the delivery projects and duplicate targets', async () => {
    const workspace = await createWorkspace();
    const backend = await attachProject(workspace, 'backend');
    const frontend = await attachProject(workspace, 'frontend');
    const delivery = await createDelivery(workspace, [backend.id]);

    await expect(
      workspace.runtime.changes.create(workspace.core, {
        deliveryId: delivery.id,
        draft: {
          title: 'Wrong project',
          description: '',
          targets: [
            {
              action: 'add',
              specId: 'frontend-spec',
              title: 'Frontend spec',
              kind: 'requirement',
              scope: { type: 'project', projectId: frontend.id },
              content: 'Not part of the delivery.',
            },
          ],
          tasks: [],
        },
      }),
    ).rejects.toMatchObject({ code: 'CHANGE_INVALID' });

    await expect(
      workspace.runtime.changes.create(workspace.core, {
        deliveryId: delivery.id,
        draft: {
          title: 'Duplicate targets',
          description: '',
          targets: [addSpec('First.'), addSpec('Second.')],
          tasks: [],
        },
      }),
    ).rejects.toMatchObject({ code: 'CHANGE_INVALID' });

    await expect(
      workspace.runtime.changes.create(workspace.core, {
        deliveryId: delivery.id,
        draft: {
          title: 'Missing target',
          description: '',
          targets: [
            {
              action: 'update',
              specId: 'missing-spec',
              baseVersion: 1,
              content: 'No such spec.',
            },
          ],
          tasks: [],
        },
      }),
    ).rejects.toMatchObject({ code: 'SPEC_NOT_FOUND' });
  });
});
