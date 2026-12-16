/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  FakeClock,
  SequentialIdGenerator,
  createTempDirectory,
  type TempDirectory,
} from '@umbraloom/test-kit';
import { createUmbraloomRuntime } from '@umbraloom/engine';
import { HostIntegrationService } from '@umbraloom/hosts';
import type { CommandContext } from '../src/commands/command';
import { createUmbraloomMcpServer } from '../src/mcp-server';

const directories: TempDirectory[] = [];

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

async function createFixture() {
  const temp = await createTempDirectory();
  directories.push(temp);
  const home = join(temp.path, 'home');
  const projectPath = join(temp.path, 'backend');
  await mkdir(projectPath);
  const clock = new FakeClock(new Date('2026-03-01T10:00:00.000Z'));
  const ids = new SequentialIdGenerator();
  const runtime = createUmbraloomRuntime({ home, clock, ids });
  const core = await runtime.coreRegistry.initCore({
    name: 'Personal',
    type: 'personal',
    id: 'personal',
    location: join(home, 'cores', 'personal'),
  });
  const attachment = await runtime.projectRegistry.attachProject({
    projectPath,
    coreRef: core.manifest.id,
  });
  const delivery = await runtime.deliveries.create(core, {
    name: 'Order refunds',
    id: 'order-refunds',
    projectIds: [attachment.project.id],
  });
  await runtime.deliverySelection.use(core, attachment.project.id, delivery.id);
  await runtime.sources.create(core, {
    id: 'refund-brief',
    title: 'Refund brief',
    kind: 'document',
    provider: 'yuque',
    locator: 'https://yuque.example/docs/refund-brief',
    accessHint: 'Read with the Yuque MCP server.',
    scope: { type: 'delivery', deliveryId: delivery.id },
  });
  await runtime.sources.capture(core, 'refund-brief', {
    content: 'Customers can request a refund within 30 days.',
  });
  const change = await runtime.changes.create(core, {
    deliveryId: delivery.id,
    id: 'refund-change',
    draft: {
      title: 'Add refund requirement',
      description: '',
      targets: [
        {
          action: 'add',
          specId: 'req-refunds',
          title: 'Refund requirements',
          kind: 'requirement',
          scope: { type: 'delivery', deliveryId: delivery.id },
          content: 'Customers can request a refund.',
        },
      ],
      tasks: [
        {
          id: 'task-refunds',
          title: 'Implement refund API',
          projectId: null,
          status: 'todo',
          specIds: ['req-refunds'],
          evidence: [],
        },
      ],
    },
  });
  await runtime.changes.apply(core, change.id);
  await runtime.knowledge.add(core, {
    title: 'Refund policy',
    content: 'Refunds are allowed within 30 days.',
    kind: 'decision',
    status: 'confirmed',
  });
  await runtime.evidence.add(core, {
    deliveryId: delivery.id,
    changeId: change.id,
    kind: 'test',
    summary: 'Refund tests passed',
    command: 'pnpm test',
  });
  const context: CommandContext = {
    version: '0.0.0-test',
    clock,
    ids,
    cwd: projectPath,
    runtime,
    hosts: new HostIntegrationService({ moduleStore: runtime.moduleStore }),
  };
  return { context, runtime, core };
}

describe('Umbraloom MCP server', () => {
  it('exposes delivery context and source access metadata to hosts', async () => {
    const { context, runtime, core } = await createFixture();
    const server = createUmbraloomMcpServer(context);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'umbraloom-test-client', version: '0.0.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    try {
      const tools = await client.listTools();
      expect(tools.tools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          'umbraloom_context',
          'umbraloom_get_spec',
          'umbraloom_recall',
          'umbraloom_get_knowledge',
          'umbraloom_list_sources',
          'umbraloom_get_source',
        ]),
      );

      const contextResult = (await client.callTool({
        name: 'umbraloom_context',
        arguments: {},
      })) as { content?: Array<{ type: string; text?: string }> };
      const contextText = contextResult.content?.[0];
      expect(contextText?.type).toBe('text');
      const contextJson = JSON.parse(contextText?.text ?? '{}') as {
        delivery: { id: string };
        currentStage: { id: string; specKinds: string[] };
        sources: Array<{ id: string; accessHint: string }>;
        openChanges: Array<{
          id: string;
          tasks: Array<{ id: string; specIds: string[] }>;
          plan: { remainingTasks: number; uncoveredTargetSpecIds: string[]; warnings: string[] };
        }>;
        knowledge: Array<{ id: string; title: string; status: string }>;
        evidence: Array<{ id: string; kind: string; summary: string }>;
      };
      expect(contextJson.delivery.id).toBe('order-refunds');
      expect(contextJson.currentStage).toMatchObject({
        id: 'requirements',
        specKinds: ['requirement'],
      });
      expect(contextJson.sources).toContainEqual(
        expect.objectContaining({
          id: 'refund-brief',
          accessHint: 'Read with the Yuque MCP server.',
        }),
      );
      expect(contextJson.openChanges).toContainEqual(
        expect.objectContaining({
          id: 'refund-change',
          tasks: [expect.objectContaining({ id: 'task-refunds', specIds: ['req-refunds'] })],
          plan: expect.objectContaining({
            remainingTasks: 1,
            uncoveredTargetSpecIds: [],
            warnings: ['1 task(s) are not done.'],
          }),
        }),
      );
      expect(contextJson.knowledge).toContainEqual(
        expect.objectContaining({ title: 'Refund policy', status: 'confirmed' }),
      );
      expect(contextJson.evidence).toContainEqual(
        expect.objectContaining({ kind: 'test', summary: 'Refund tests passed' }),
      );

      const recallResult = (await client.callTool({
        name: 'umbraloom_recall',
        arguments: { query: 'refund' },
      })) as { content?: Array<{ type: string; text?: string }> };
      const recallJson = JSON.parse(recallResult.content?.[0]?.text ?? '{}') as {
        hits: Array<{ type: string; title: string }>;
      };
      expect(recallJson.hits).toContainEqual(
        expect.objectContaining({ type: 'knowledge', title: 'Refund policy' }),
      );

      const knowledgeId = contextJson.knowledge.find(
        (entry) => entry.title === 'Refund policy',
      )?.id;
      expect(knowledgeId).toBeDefined();
      const knowledgeResult = (await client.callTool({
        name: 'umbraloom_get_knowledge',
        arguments: { knowledgeId: knowledgeId! },
      })) as { content?: Array<{ type: string; text?: string }> };
      const knowledgeJson = JSON.parse(knowledgeResult.content?.[0]?.text ?? '{}') as {
        content: string;
      };
      expect(knowledgeJson.content).toBe('Refunds are allowed within 30 days.');

      await runtime.changes.verify(core, 'refund-change');
      const specResult = (await client.callTool({
        name: 'umbraloom_get_spec',
        arguments: { specId: 'req-refunds' },
      })) as { content?: Array<{ type: string; text?: string }> };
      const specText = specResult.content?.[0];
      const specJson = JSON.parse(specText?.text ?? '{}') as {
        spec: { title: string };
        version: { content: string };
      };
      expect(specJson.spec.title).toBe('Refund requirements');
      expect(specJson.version.content).toBe('Customers can request a refund.');

      const sourceResult = (await client.callTool({
        name: 'umbraloom_get_source',
        arguments: { sourceId: 'refund-brief', includeContent: true },
      })) as { content?: Array<{ type: string; text?: string }> };
      const sourceText = sourceResult.content?.[0];
      const sourceJson = JSON.parse(sourceText?.text ?? '{}') as {
        source: { locator: string };
        content: string;
      };
      expect(sourceJson.source.locator).toBe('https://yuque.example/docs/refund-brief');
      expect(sourceJson.content).toContain('within 30 days');
    } finally {
      await client.close();
      await server.close();
    }
  });
});
