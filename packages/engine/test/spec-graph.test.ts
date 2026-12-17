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
  deliveryId: string;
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
  const projectPath = join(temp.path, 'backend');
  await mkdir(projectPath);
  const attachment = await runtime.projectRegistry.attachProject({
    projectPath,
    coreRef: core.manifest.id,
  });
  const delivery = await runtime.deliveries.create(core, {
    name: 'Order refunds',
    id: 'order-refunds',
    projectIds: [attachment.project.id],
  });
  return { temp, runtime, core, deliveryId: delivery.id };
}

function addTarget(
  specId: string,
  title: string,
  kind: string,
  basis: NonNullable<ChangeDraft['targets'][number]['basis']> = [],
): ChangeDraft['targets'][number] {
  return {
    action: 'add',
    specId,
    title,
    kind,
    scope: { type: 'delivery', deliveryId: 'order-refunds' },
    content: `${title} content.`,
    basis,
  };
}

function updateTarget(
  specId: string,
  baseVersion: number,
  basis?: ChangeDraft['targets'][number]['basis'],
): ChangeDraft['targets'][number] {
  return {
    action: 'update',
    specId,
    baseVersion,
    content: `${specId} content updated.`,
    ...(basis === undefined ? {} : { basis }),
  };
}

async function mergeChange(
  workspace: Workspace,
  targets: ChangeDraft['targets'],
  id: string,
): Promise<void> {
  const created = await workspace.runtime.changes.create(workspace.core, {
    deliveryId: workspace.deliveryId,
    draft: { title: 'Change', description: '', targets, tasks: [] },
    id,
  });
  await workspace.runtime.changes.apply(workspace.core, created.id);
  await workspace.runtime.changes.verify(workspace.core, created.id);
}

describe('Specification basis and impact', () => {
  it('pins Core basis references, preserves them on update, and reports source or knowledge drift', async () => {
    const workspace = await createWorkspace();
    const source = await workspace.runtime.sources.create(workspace.core, {
      id: 'refund-brief',
      title: 'Refund brief',
      kind: 'document',
      provider: 'manual',
      locator: 'https://example.test/refund-brief',
      scope: { type: 'delivery', deliveryId: workspace.deliveryId },
    });
    await workspace.runtime.sources.capture(workspace.core, source.id, {
      content: 'Refunds are allowed within 30 days.',
    });
    const knowledge = await workspace.runtime.knowledge.add(workspace.core, {
      kind: 'decision',
      title: 'Refund policy',
      content: 'Refunds are allowed within 30 days.',
      status: 'confirmed',
      deliveryId: workspace.deliveryId,
    });
    const evidence = await workspace.runtime.evidence.add(workspace.core, {
      deliveryId: workspace.deliveryId,
      summary: 'Refund tests passed',
    });

    await mergeChange(
      workspace,
      [
        addTarget('req-refunds', 'Refund requirements', 'requirement', [
          { type: 'source', id: source.id },
          { type: 'knowledge', id: knowledge.id },
          { type: 'evidence', id: evidence.id },
        ]),
      ],
      'add-requirement',
    );
    const initial = await workspace.runtime.specs.get(workspace.core, 'req-refunds');
    expect(initial.version.basis).toEqual([
      { type: 'source', id: 'refund-brief', version: 1 },
      { type: 'knowledge', id: knowledge.id, revision: expect.any(String) },
      { type: 'evidence', id: evidence.id, revision: expect.any(String) },
    ]);
    expect(
      await workspace.runtime.specGraph.freshness(workspace.core, 'req-refunds'),
    ).toMatchObject({ stale: false });

    await mergeChange(workspace, [updateTarget('req-refunds', 1)], 'update-requirement');
    expect(
      (await workspace.runtime.specs.get(workspace.core, 'req-refunds')).version.basis,
    ).toEqual(initial.version.basis);

    await workspace.runtime.sources.capture(workspace.core, source.id, {
      content: 'Refunds are allowed within 14 days.',
    });
    await workspace.runtime.knowledge.setStatus(workspace.core, knowledge.id, 'superseded');
    const freshness = await workspace.runtime.specGraph.freshness(workspace.core, 'req-refunds');
    expect(freshness.stale).toBe(true);
    expect(freshness.basis.filter((item) => item.stale).map((item) => item.reference.type)).toEqual(
      ['source', 'knowledge'],
    );
  });

  it('resolves new and updated specs in one change regardless of target order', async () => {
    const workspace = await createWorkspace();
    await mergeChange(
      workspace,
      [
        addTarget('system-refunds', 'Refund system analysis', 'system-analysis', [
          { type: 'spec', id: 'req-refunds' },
        ]),
        addTarget('req-refunds', 'Refund requirements', 'requirement'),
      ],
      'add-requirement-and-analysis',
    );
    expect(
      (await workspace.runtime.specs.get(workspace.core, 'system-refunds')).version.basis,
    ).toEqual([{ type: 'spec', id: 'req-refunds', version: 1 }]);

    await mergeChange(
      workspace,
      [
        updateTarget('system-refunds', 1, [{ type: 'spec', id: 'req-refunds' }]),
        updateTarget('req-refunds', 1),
      ],
      'update-requirement-and-analysis',
    );
    expect(
      (await workspace.runtime.specs.get(workspace.core, 'system-refunds')).version.basis,
    ).toEqual([{ type: 'spec', id: 'req-refunds', version: 2 }]);
  });

  it('reports direct and transitive impact after an upstream specification changes', async () => {
    const workspace = await createWorkspace();
    const source = await workspace.runtime.sources.create(workspace.core, {
      id: 'refund-brief',
      title: 'Refund brief',
      kind: 'document',
      provider: 'manual',
      locator: 'https://example.test/refund-brief',
      scope: { type: 'delivery', deliveryId: workspace.deliveryId },
    });
    await workspace.runtime.sources.capture(workspace.core, source.id, {
      content: 'Refund source.',
    });
    await mergeChange(
      workspace,
      [
        addTarget('req-refunds', 'Refund requirements', 'requirement', [
          { type: 'source', id: 'refund-brief' },
        ]),
        addTarget('system-refunds', 'Refund system analysis', 'system-analysis', [
          { type: 'spec', id: 'req-refunds' },
        ]),
        addTarget('test-refunds', 'Refund test analysis', 'test-analysis', [
          { type: 'spec', id: 'system-refunds' },
        ]),
        addTarget('case-refunds', 'Refund test cases', 'test-case', [
          { type: 'spec', id: 'test-refunds' },
        ]),
      ],
      'add-chain',
    );

    await mergeChange(
      workspace,
      [updateTarget('req-refunds', 1, [{ type: 'source', id: 'refund-brief' }])],
      'update-requirement',
    );

    const stale = await workspace.runtime.specGraph.stale(workspace.core, {
      deliveryId: workspace.deliveryId,
    });
    expect(stale.map((item) => item.specId)).toEqual(['system-refunds']);

    const impact = await workspace.runtime.specGraph.impact(workspace.core, 'req-refunds');
    expect(
      impact.entries.map((entry) => [entry.specId, entry.distance, entry.via, entry.stale]),
    ).toEqual([
      ['system-refunds', 1, [], true],
      ['test-refunds', 2, ['system-refunds'], false],
      ['case-refunds', 3, ['system-refunds', 'test-refunds'], false],
    ]);

    const archived = await workspace.runtime.deliveryLifecycle.archive(
      workspace.core,
      workspace.deliveryId,
    );
    expect(archived.status).toBe('archived');
  });

  it('rejects a spec that lists itself as its own basis', async () => {
    const workspace = await createWorkspace();
    const created = await workspace.runtime.changes.create(workspace.core, {
      deliveryId: workspace.deliveryId,
      draft: {
        title: 'Self basis',
        description: '',
        targets: [
          addTarget('req-refunds', 'Refund requirements', 'requirement', [
            { type: 'spec', id: 'req-refunds' },
          ]),
        ],
        tasks: [],
      },
    });
    await workspace.runtime.changes.apply(workspace.core, created.id);
    await expect(
      workspace.runtime.changes.verify(workspace.core, created.id),
    ).rejects.toMatchObject({ code: 'SPEC_BASIS_INVALID' });
  });
});
