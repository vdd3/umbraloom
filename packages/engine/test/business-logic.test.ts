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
  backend: string;
  frontend: string;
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
  const backendPath = join(temp.path, 'backend');
  const frontendPath = join(temp.path, 'frontend');
  await mkdir(backendPath);
  await mkdir(frontendPath);
  const backend = (
    await runtime.projectRegistry.attachProject({
      projectPath: backendPath,
      coreRef: core.manifest.id,
    })
  ).project.id;
  const frontend = (
    await runtime.projectRegistry.attachProject({
      projectPath: frontendPath,
      coreRef: core.manifest.id,
    })
  ).project.id;
  return { temp, runtime, core, backend, frontend };
}

describe('BusinessLogicService', () => {
  it('initializes from a project baseline and applies delivery deltas', async () => {
    const workspace = await createWorkspace();
    expect(await workspace.runtime.businessLogic.current(workspace.core)).toBeNull();

    const baseline = await workspace.runtime.businessLogic.apply(workspace.core, {
      schemaVersion: 1,
      baseVersion: null,
      source: 'initialization',
      deliveryId: null,
      projectIds: [workspace.backend],
      operations: [
        {
          op: 'add',
          rule: {
            id: 'refund-window',
            kind: 'rule',
            title: 'Refund window',
            content: 'Refunds are allowed within 7 days.',
            summary: 'Refund window is 7 days.',
            projectIds: [workspace.backend],
          },
        },
      ],
    });
    expect(baseline.version).toBe(1);
    expect(baseline.projectIds).toEqual([workspace.backend]);
    expect(baseline.rules.map((rule) => rule.id)).toEqual(['refund-window']);

    let knowledge = await workspace.runtime.knowledge.list(workspace.core, { kind: 'business' });
    expect(knowledge).toHaveLength(1);
    expect(knowledge[0]).toMatchObject({
      businessRuleId: 'refund-window',
      status: 'confirmed',
      content: 'Refund window is 7 days.',
    });

    const updated = await workspace.runtime.businessLogic.apply(workspace.core, {
      schemaVersion: 1,
      baseVersion: 1,
      source: 'delivery',
      deliveryId: 'order-refunds',
      projectIds: [workspace.backend, workspace.frontend],
      operations: [
        {
          op: 'update',
          ruleId: 'refund-window',
          content: 'Refunds are allowed within 14 days.',
          summary: 'Refund window is 14 days.',
        },
        {
          op: 'add',
          rule: {
            id: 'refund-audit',
            kind: 'invariant',
            title: 'Refund audit',
            content: 'Partial refunds require an audit entry.',
            summary: '',
            projectIds: [workspace.frontend],
          },
        },
      ],
    });
    expect(updated.version).toBe(2);
    expect(updated.baseVersion).toBe(1);
    expect(updated.deliveryId).toBe('order-refunds');
    expect(updated.projectIds).toEqual([workspace.backend, workspace.frontend].sort());
    expect(updated.rules.find((rule) => rule.id === 'refund-window')?.content).toBe(
      'Refunds are allowed within 14 days.',
    );
    expect(updated.rules.find((rule) => rule.id === 'refund-audit')?.kind).toBe('invariant');

    knowledge = await workspace.runtime.knowledge.list(workspace.core, { kind: 'business' });
    expect(knowledge.map((entry) => entry.businessRuleId).sort()).toEqual([
      'refund-audit',
      'refund-window',
    ]);
    expect(knowledge.find((entry) => entry.businessRuleId === 'refund-window')?.content).toBe(
      'Refund window is 14 days.',
    );

    const history = await workspace.runtime.businessLogic.history(workspace.core);
    expect(history.map((item) => item.version)).toEqual([1, 2]);

    await expect(
      workspace.runtime.businessLogic.apply(workspace.core, {
        schemaVersion: 1,
        baseVersion: 1,
        source: 'delivery',
        deliveryId: 'stale-delivery',
        projectIds: [workspace.backend],
        operations: [
          {
            op: 'remove',
            ruleId: 'refund-window',
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'BUSINESS_BASE_VERSION_CONFLICT' });
  });

  it('supersedes projected knowledge when a rule is removed', async () => {
    const workspace = await createWorkspace();
    await workspace.runtime.businessLogic.apply(workspace.core, {
      schemaVersion: 1,
      baseVersion: null,
      source: 'initialization',
      deliveryId: null,
      projectIds: [workspace.backend],
      operations: [
        {
          op: 'add',
          rule: {
            id: 'refund-window',
            kind: 'rule',
            title: 'Refund window',
            content: 'Refunds are allowed within 7 days.',
            summary: 'Refund window is 7 days.',
            projectIds: [workspace.backend],
          },
        },
      ],
    });

    await workspace.runtime.businessLogic.apply(workspace.core, {
      schemaVersion: 1,
      baseVersion: 1,
      source: 'delivery',
      deliveryId: 'order-refunds',
      projectIds: [workspace.backend],
      operations: [{ op: 'remove', ruleId: 'refund-window' }],
    });

    const knowledge = await workspace.runtime.knowledge.get(
      workspace.core,
      'business-rule-refund-window',
    );
    expect(knowledge.status).toBe('superseded');
  });

  it('validates project IDs and rule operations', async () => {
    const workspace = await createWorkspace();
    await expect(
      workspace.runtime.businessLogic.apply(workspace.core, {
        schemaVersion: 1,
        baseVersion: null,
        source: 'initialization',
        deliveryId: null,
        projectIds: ['missing-project'],
        operations: [],
      }),
    ).rejects.toMatchObject({ code: 'BUSINESS_PROJECT_NOT_FOUND' });

    await workspace.runtime.businessLogic.apply(workspace.core, {
      schemaVersion: 1,
      baseVersion: null,
      source: 'initialization',
      deliveryId: null,
      projectIds: [workspace.backend],
      operations: [
        {
          op: 'add',
          rule: {
            id: 'refund-window',
            kind: 'rule',
            title: 'Refund window',
            content: 'Refunds are allowed within 7 days.',
            summary: '',
            projectIds: [workspace.backend],
          },
        },
      ],
    });

    await expect(
      workspace.runtime.businessLogic.apply(workspace.core, {
        schemaVersion: 1,
        baseVersion: 1,
        source: 'delivery',
        deliveryId: 'order-refunds',
        projectIds: [workspace.backend],
        operations: [
          {
            op: 'add',
            rule: {
              id: 'refund-window',
              kind: 'rule',
              title: 'Duplicate',
              content: 'Duplicate.',
              summary: '',
              projectIds: [workspace.backend],
            },
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'BUSINESS_RULE_ID_CONFLICT' });

    await expect(
      workspace.runtime.businessLogic.apply(workspace.core, {
        schemaVersion: 1,
        baseVersion: 1,
        source: 'delivery',
        deliveryId: 'order-refunds',
        projectIds: [workspace.backend],
        operations: [
          {
            op: 'update',
            ruleId: 'missing-rule',
            content: 'Missing.',
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'BUSINESS_RULE_NOT_FOUND' });
  });
});
