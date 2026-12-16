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

async function attachProject(workspace: Workspace, name: string): Promise<string> {
  const path = join(workspace.temp.path, name);
  await mkdir(path);
  const attachment = await workspace.runtime.projectRegistry.attachProject({
    projectPath: path,
    coreRef: workspace.core.manifest.id,
  });
  return attachment.project.id;
}

describe('Knowledge, recall, evidence, and archive notes', () => {
  it('updates knowledge, records evidence, and recalls archived memory', async () => {
    const workspace = await createWorkspace();
    const projectId = await attachProject(workspace, 'backend');
    const delivery = await workspace.runtime.deliveries.create(workspace.core, {
      name: 'Order refunds',
      id: 'order-refunds',
      projectIds: [projectId],
    });

    const change = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: delivery.id,
      id: 'refund-change',
      draft: {
        title: 'Refund requirement',
        description: '',
        targets: [
          {
            action: 'add',
            specId: 'req-refunds',
            title: 'Refund requirements',
            kind: 'requirement',
            scope: { type: 'delivery', deliveryId: delivery.id },
            content: 'Customers can request a refund within 30 days.',
          },
        ],
        tasks: [],
      },
    });
    await workspace.runtime.changes.apply(workspace.core, change.id);
    await workspace.runtime.changes.verify(workspace.core, change.id);

    await workspace.runtime.sources.create(workspace.core, {
      id: 'refund-brief',
      title: 'Refund brief',
      kind: 'document',
      provider: 'manual',
      locator: 'https://example.test/refund-brief',
      scope: { type: 'delivery', deliveryId: delivery.id },
    });
    await workspace.runtime.sources.capture(workspace.core, 'refund-brief', {
      content: 'Refund policy is 30 days.',
    });

    const evidence = await workspace.runtime.evidence.add(workspace.core, {
      deliveryId: delivery.id,
      changeId: change.id,
      kind: 'test',
      summary: 'Refund tests passed',
      command: 'pnpm test',
      url: 'https://ci.example.test/runs/1',
    });
    expect(evidence.id).toMatch(/^evd-/);
    expect(await workspace.runtime.evidence.list(workspace.core, { changeId: change.id })).toEqual([
      evidence,
    ]);
    expect(
      (
        await workspace.runtime.events.list(workspace.core, {
          deliveryId: delivery.id,
          type: 'evidence.recorded',
        })
      ).length,
    ).toBe(1);

    const candidate = await workspace.runtime.knowledge.add(workspace.core, {
      kind: 'decision',
      title: 'Refund policy',
      content: 'Refunds are allowed within 30 days.',
      deliveryId: delivery.id,
    });
    const confirmed = await workspace.runtime.knowledge.setStatus(
      workspace.core,
      candidate.id,
      'confirmed',
    );
    expect(confirmed.status).toBe('confirmed');
    expect(
      await workspace.runtime.knowledge.list(workspace.core, {
        status: 'confirmed',
        kind: 'decision',
      }),
    ).toEqual([confirmed]);
    expect(
      (await workspace.runtime.events.list(workspace.core, { type: 'knowledge.status-changed' }))
        .length,
    ).toBe(1);

    const pending = await workspace.runtime.knowledge.add(workspace.core, {
      kind: 'note',
      title: 'Refund alternative',
      content: 'A candidate note about a 14-day refund window.',
    });

    const archived = await workspace.runtime.deliveries.archive(
      workspace.core,
      delivery.id,
      'Refund requirement completed.',
    );
    expect(archived.archiveNote).toBe('Refund requirement completed.');
    await expect(
      workspace.runtime.evidence.add(workspace.core, {
        deliveryId: delivery.id,
        summary: 'This should be rejected.',
      }),
    ).rejects.toMatchObject({ code: 'DELIVERY_NOT_ACTIVE' });

    await workspace.runtime.deliveries.create(workspace.core, {
      name: 'Active refund follow-up',
      id: 'active-refund',
      projectIds: [projectId],
    });

    const recalled = await workspace.runtime.recall.recall(workspace.core, 'refund');
    expect(recalled.hits.map((hit) => hit.type)).toEqual(
      expect.arrayContaining(['delivery', 'spec', 'source', 'knowledge']),
    );
    expect(recalled.hits.some((hit) => hit.id === 'active-refund')).toBe(false);
    expect(recalled.hits.some((hit) => hit.id === pending.id)).toBe(false);
    expect(
      (await workspace.runtime.evidence.list(workspace.core, { deliveryId: delivery.id })).length,
    ).toBe(1);

    const withCandidates = await workspace.runtime.recall.recall(workspace.core, 'refund', {
      includeCandidates: true,
    });
    expect(withCandidates.hits.some((hit) => hit.id === pending.id)).toBe(true);

    const withActive = await workspace.runtime.recall.recall(workspace.core, 'refund', {
      includeActive: true,
    });
    expect(withActive.hits.some((hit) => hit.id === 'active-refund')).toBe(true);
    await expect(workspace.runtime.recall.recall(workspace.core, '   ')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });
});
