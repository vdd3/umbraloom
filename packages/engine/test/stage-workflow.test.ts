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
  stageWorkflowPath,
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

async function createDelivery(workspace: Workspace, projectId: string) {
  return workspace.runtime.deliveries.create(workspace.core, {
    name: 'Order refunds',
    projectIds: [projectId],
  });
}

function deliverySpec(
  specId: string,
  title: string,
  kind: string,
  content: string,
  projectId?: string,
): ChangeDraft['targets'][number] {
  return {
    action: 'add',
    specId,
    title,
    kind,
    scope:
      projectId === undefined
        ? { type: 'delivery', deliveryId: 'order-refunds' }
        : { type: 'project', projectId },
    content,
  };
}

async function mergeChange(
  workspace: Workspace,
  deliveryId: string,
  draft: ChangeDraft,
  id: string,
): Promise<string> {
  const created = await workspace.runtime.changes.create(workspace.core, {
    deliveryId,
    draft,
    id,
  });
  await workspace.runtime.changes.apply(workspace.core, created.id);
  await workspace.runtime.changes.verify(workspace.core, created.id);
  return created.id;
}

function allStageSpecs(): ChangeDraft {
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

describe('Stage workflow', () => {
  it('starts with the default framework-first plan and gates stage completion', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);

    const initial = await workspace.runtime.stages.get(workspace.core, delivery.id);
    expect(
      initial.stages.map((stage) => [stage.id, stage.specKinds.join('|'), stage.status]),
    ).toEqual([
      ['requirements', 'requirement', 'active'],
      ['system-analysis', 'system-analysis', 'pending'],
      ['framework', 'framework', 'pending'],
      ['fill', 'implementation', 'pending'],
      ['verify', 'test-analysis|test-case', 'pending'],
    ]);
    expect(await workspace.core.storage.read(stageWorkflowPath(delivery.id))).toBeNull();

    const blocked = await workspace.runtime.stages.gate(
      workspace.core,
      delivery.id,
      'requirements',
    );
    expect(blocked).toMatchObject({
      ready: false,
      specIds: [],
      openChangeIds: [],
    });

    await mergeChange(workspace, delivery.id, allStageSpecs(), 'add-stage-specs');

    const ready = await workspace.runtime.stages.gate(workspace.core, delivery.id, 'requirements');
    expect(ready.ready).toBe(true);
    expect(ready.specIds).toEqual(['req-refunds']);

    await expect(
      workspace.runtime.stages.reopen(workspace.core, delivery.id, 'fill'),
    ).rejects.toMatchObject({ code: 'STAGE_REENTRY_INVALID' });

    const requirements = await workspace.runtime.stages.next(workspace.core, delivery.id);
    expect(requirements.completedStageId).toBe('requirements');
    expect(requirements.currentStageId).toBe('system-analysis');

    const design = await workspace.runtime.stages.next(workspace.core, delivery.id);
    expect(design.completedStageId).toBe('system-analysis');
    expect(design.currentStageId).toBe('framework');

    expect(
      (await workspace.runtime.stages.get(workspace.core, delivery.id)).stages.map(
        (stage) => stage.status,
      ),
    ).toEqual(['done', 'done', 'active', 'pending', 'pending']);

    const pendingFill = await workspace.runtime.stages.gate(workspace.core, delivery.id, 'fill');
    expect(pendingFill.ready).toBe(false);
    expect(pendingFill.previousStageIdsNotDone).toEqual(['framework']);

    await expect(
      workspace.runtime.stages.reopen(workspace.core, delivery.id, 'fill'),
    ).rejects.toMatchObject({ code: 'STAGE_REENTRY_INVALID' });

    const framework = await workspace.runtime.stages.next(workspace.core, delivery.id);
    expect(framework.currentStageId).toBe('fill');
    const fill = await workspace.runtime.stages.next(workspace.core, delivery.id);
    expect(fill.currentStageId).toBe('verify');
    const verify = await workspace.runtime.stages.next(workspace.core, delivery.id);
    expect(verify.currentStageId).toBeNull();

    await expect(workspace.runtime.stages.next(workspace.core, delivery.id)).rejects.toMatchObject({
      code: 'STAGE_NOT_ACTIVE',
    });

    const completedEvents = await workspace.runtime.events.list(workspace.core, {
      deliveryId: delivery.id,
      type: 'stage.completed',
    });
    expect(completedEvents.map((event) => event.payload)).toEqual([
      { stageId: 'requirements', nextStageId: 'system-analysis' },
      { stageId: 'system-analysis', nextStageId: 'framework' },
      { stageId: 'framework', nextStageId: 'fill' },
      { stageId: 'fill', nextStageId: 'verify' },
      { stageId: 'verify', nextStageId: null },
    ]);

    const saved = await workspace.core.storage.read(stageWorkflowPath(delivery.id));
    expect(saved).toContain('status: done');
    expect(saved).not.toContain('status: active');
  });

  it('replaces the stage plan before any stage is done', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);

    const workflow = await workspace.runtime.stages.setPlan(workspace.core, delivery.id, {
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
          description: 'Implement the requirement.',
          specKinds: ['implementation'],
          specKindMode: 'all',
        },
      ],
    });
    expect(workflow.stages.map((stage) => [stage.id, stage.status])).toEqual([
      ['discovery', 'active'],
      ['delivery', 'pending'],
    ]);

    await mergeChange(
      workspace,
      delivery.id,
      {
        title: 'Add discovery spec',
        description: '',
        targets: [
          deliverySpec('req-refunds', 'Refund requirements', 'requirement', 'Refund requirements.'),
        ],
        tasks: [],
      },
      'add-discovery-spec',
    );
    const advanced = await workspace.runtime.stages.next(workspace.core, delivery.id);
    expect(advanced.currentStageId).toBe('delivery');

    await expect(
      workspace.runtime.stages.setPlan(workspace.core, delivery.id, {
        schemaVersion: 2,
        stages: [
          {
            id: 'replacement',
            title: 'Replacement',
            description: '',
            specKinds: ['implementation'],
            specKindMode: 'all',
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'STAGE_PLAN_LOCKED' });
  });

  it('requires test analysis or test cases for the verify stage', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);

    await mergeChange(
      workspace,
      delivery.id,
      {
        title: 'Add delivery specs without test analysis',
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
        ],
        tasks: [],
      },
      'add-specs-without-tests',
    );

    for (let index = 0; index < 4; index += 1) {
      await workspace.runtime.stages.next(workspace.core, delivery.id);
    }

    const blocked = await workspace.runtime.stages.gate(workspace.core, delivery.id, 'verify');
    expect(blocked.ready).toBe(false);
    expect(blocked.missingSpecKinds).toEqual(['test-analysis', 'test-case']);

    await mergeChange(
      workspace,
      delivery.id,
      {
        title: 'Add refund test case',
        description: '',
        targets: [
          deliverySpec('test-case-refunds', 'Refund test case', 'test-case', 'Refund test case.'),
        ],
        tasks: [],
      },
      'add-test-case',
    );

    const ready = await workspace.runtime.stages.gate(workspace.core, delivery.id, 'verify');
    expect(ready.ready).toBe(true);
    expect(ready.specIds).toEqual(['test-case-refunds']);
    const completed = await workspace.runtime.stages.next(workspace.core, delivery.id);
    expect(completed.currentStageId).toBeNull();
  });

  it('blocks a gate while changes for the stage are still open', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);

    await mergeChange(
      workspace,
      delivery.id,
      {
        title: 'Add requirement specs',
        description: '',
        targets: [
          deliverySpec('req-refunds', 'Refund requirements', 'requirement', 'Refund requirements.'),
          deliverySpec(
            'backend-requirements',
            'Backend requirements',
            'requirement',
            'Backend requirements.',
            projectId,
          ),
        ],
        tasks: [],
      },
      'add-requirements',
    );

    const baseline = await workspace.runtime.stages.gate(
      workspace.core,
      delivery.id,
      'requirements',
    );
    expect(baseline.ready).toBe(true);
    expect(baseline.specIds).toEqual(['backend-requirements', 'req-refunds']);

    const update = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      id: 'open-update',
      draft: {
        title: 'Clarify refund requirements',
        description: '',
        targets: [
          {
            action: 'update',
            specId: 'req-refunds',
            baseVersion: 1,
            content: 'Refund requirements, clarified.',
          },
        ],
        tasks: [],
      },
    });
    const addition = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      id: 'open-addition',
      draft: {
        title: 'Add more requirements',
        description: '',
        targets: [deliverySpec('refund-limits', 'Refund limits', 'requirement', 'Refund limits.')],
        tasks: [],
      },
    });

    const blocked = await workspace.runtime.stages.gate(
      workspace.core,
      delivery.id,
      'requirements',
    );
    expect(blocked.ready).toBe(false);
    expect(blocked.openChangeIds).toEqual([addition.id, update.id].sort());
    expect(blocked.specIds).toEqual(['backend-requirements', 'req-refunds']);

    await expect(workspace.runtime.stages.next(workspace.core, delivery.id)).rejects.toMatchObject({
      code: 'STAGE_GATE_BLOCKED',
    });
  });

  it('re-enters an earlier stage and resets later progress', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);
    await mergeChange(workspace, delivery.id, allStageSpecs(), 'add-stage-specs');

    for (const expected of ['requirements', 'system-analysis', 'framework', 'fill', 'verify']) {
      const result = await workspace.runtime.stages.next(workspace.core, delivery.id);
      expect(result.completedStageId).toBe(expected);
    }

    expect(
      (await workspace.runtime.stages.get(workspace.core, delivery.id)).stages.every(
        (stage) => stage.status === 'done',
      ),
    ).toBe(true);

    const reopened = await workspace.runtime.stages.reopen(
      workspace.core,
      delivery.id,
      'system-analysis',
    );
    expect(reopened.changed).toBe(true);
    expect(reopened.resetStageIds).toEqual(['system-analysis', 'framework', 'fill', 'verify']);
    expect(reopened.workflow.stages.map((stage) => stage.status)).toEqual([
      'done',
      'active',
      'pending',
      'pending',
      'pending',
    ]);

    const reopenedAgain = await workspace.runtime.stages.reopen(
      workspace.core,
      delivery.id,
      'system-analysis',
    );
    expect(reopenedAgain.changed).toBe(false);
    expect(reopenedAgain.resetStageIds).toEqual([]);
    expect(reopenedAgain.workflow.stages[1]?.status).toBe('active');
    expect(reopenedAgain.workflow.stages.map((stage) => stage.status)).toEqual([
      'done',
      'active',
      'pending',
      'pending',
      'pending',
    ]);

    const next = await workspace.runtime.stages.next(workspace.core, delivery.id);
    expect(next.currentStageId).toBe('framework');

    const reopenEvents = await workspace.runtime.events.list(workspace.core, {
      deliveryId: delivery.id,
      type: 'stage.reopened',
    });
    expect(reopenEvents).toHaveLength(1);
    expect(reopenEvents[0]?.payload).toEqual({
      stageId: 'system-analysis',
      resetStageIds: ['system-analysis', 'framework', 'fill', 'verify'],
    });
  });

  it('rejects a malformed persisted stage workflow', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await createDelivery(workspace, projectId);

    await workspace.core.storage.write(
      stageWorkflowPath(delivery.id),
      [
        'schemaVersion: 2',
        `deliveryId: ${delivery.id}`,
        'stages:',
        '  - id: requirements',
        '    title: Requirements',
        '    specKinds:',
        '      - requirement',
        '    status: done',
        '  - id: system-analysis',
        '    title: System Analysis',
        '    specKinds:',
        '      - system-analysis',
        '    status: active',
        '  - id: fill',
        '    title: Fill',
        '    specKinds:',
        '      - implementation',
        '    status: done',
        '',
      ].join('\n'),
    );

    await expect(workspace.runtime.stages.get(workspace.core, delivery.id)).rejects.toMatchObject({
      code: 'STAGE_INVALID',
    });
  });
});
