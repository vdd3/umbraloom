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
  const context: CommandContext = {
    version: '0.0.0-test',
    clock,
    ids,
    cwd: projectPath,
    runtime,
    hosts: new HostIntegrationService({ moduleStore: runtime.moduleStore }),
  };
  return { context };
}

describe('Umbraloom MCP server', () => {
  it('exposes delivery context and source access metadata to hosts', async () => {
    const { context } = await createFixture();
    const server = createUmbraloomMcpServer(context);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'umbraloom-test-client', version: '0.0.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    try {
      const tools = await client.listTools();
      expect(tools.tools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          'umbraloom_context',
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
