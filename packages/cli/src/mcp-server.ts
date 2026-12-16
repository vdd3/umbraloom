/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  diagnoseChangePlan,
  EngineError,
  type CoreHandle,
  type Source,
  type SpecMeta,
  type Task,
} from '@umbraloom/engine';
import * as z from 'zod/v4';
import type { CommandContext } from './commands/command';

interface McpScope {
  core: CoreHandle;
  projectId: string | null;
  deliveryId: string | null;
}

export function createUmbraloomMcpServer(context: CommandContext): McpServer {
  const server = new McpServer({ name: 'umbraloom', version: context.version });

  server.registerTool(
    'umbraloom_context',
    {
      description:
        'Read the current Umbraloom Core, project, selected delivery, stage requirements, specs, sources, knowledge, evidence, open changes, and tasks.',
      inputSchema: {
        deliveryId: z
          .string()
          .optional()
          .describe('Optional delivery ID; defaults to the selected delivery'),
      },
    },
    async ({ deliveryId }) => {
      try {
        const scope = await resolveMcpScope(context, deliveryId);
        if (!scope.deliveryId) {
          const deliveries = await context.runtime.deliveries.list(scope.core);
          return jsonResult({
            core: coreSummary(scope.core),
            projectId: scope.projectId,
            delivery: null,
            activeDeliveries: deliveries.map((item) => ({
              id: item.id,
              name: item.name,
              projectIds: item.projectIds,
            })),
          });
        }

        const delivery = await context.runtime.deliveries.get(scope.core, scope.deliveryId);
        const workflow = await context.runtime.stages.get(scope.core, delivery.id);
        const activeStage = workflow.stages.find((stage) => stage.status === 'active') ?? null;
        const specs = (await context.runtime.specs.list(scope.core)).filter((spec) =>
          specBelongsToDelivery(spec, delivery.id, delivery.projectIds),
        );
        const sources = await context.runtime.sources.listForDelivery(scope.core, delivery.id);
        const evidence = await context.runtime.evidence.list(scope.core, {
          deliveryId: delivery.id,
        });
        const knowledge = (await context.runtime.knowledge.list(scope.core))
          .filter(
            (entry) =>
              entry.status !== 'superseded' &&
              (entry.deliveryId === null || entry.deliveryId === delivery.id),
          )
          .map((entry) => ({
            id: entry.id,
            title: entry.title,
            kind: entry.kind,
            status: entry.status,
            deliveryId: entry.deliveryId,
            updatedAt: entry.updatedAt,
          }));
        const changes = (
          await context.runtime.changes.list(scope.core, { deliveryId: delivery.id })
        )
          .filter((change) => change.status !== 'merged')
          .map((change) => {
            const plan = diagnoseChangePlan(change);
            return {
              id: change.id,
              title: change.title,
              status: change.status,
              targets: change.targets.map((target) => target.specId),
              tasks: change.tasks,
              plan: {
                totalTasks: plan.totalTasks,
                doneTasks: plan.doneTasks,
                remainingTasks: plan.remainingTasks,
                uncoveredTargetSpecIds: plan.uncoveredTargetSpecIds,
                warnings: plan.warnings,
              },
            };
          });
        const tasks = await context.runtime.tasks.list(scope.core, {
          deliveryId: delivery.id,
          status: 'open',
        });

        return jsonResult({
          core: coreSummary(scope.core),
          projectId: scope.projectId,
          delivery: {
            id: delivery.id,
            name: delivery.name,
            status: delivery.status,
            projectIds: delivery.projectIds,
          },
          currentStage: activeStage
            ? {
                id: activeStage.id,
                title: activeStage.title,
                specKinds: activeStage.specKinds,
                specKindMode: activeStage.specKindMode,
              }
            : null,
          stages: workflow.stages.map((stage) => ({
            id: stage.id,
            title: stage.title,
            status: stage.status,
            specKinds: stage.specKinds,
            specKindMode: stage.specKindMode,
          })),
          specs: specs.map((spec) => ({
            id: spec.id,
            title: spec.title,
            kind: spec.kind,
            scope: spec.scope,
            currentVersion: spec.currentVersion,
          })),
          sources: sources.map(sourceSummary),
          knowledge,
          evidence,
          openChanges: changes,
          openTasks: tasks.map(taskSummary),
        });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    'umbraloom_get_spec',
    {
      description:
        'Read a specification with its metadata and selected version content for planning or review.',
      inputSchema: {
        specId: z.string().describe('Spec ID'),
        version: z.number().int().positive().optional().describe('Optional spec version'),
      },
    },
    async ({ specId, version }) => {
      try {
        const scope = await resolveMcpScope(context);
        const document = await context.runtime.specs.get(scope.core, specId, version);
        return jsonResult({
          spec: document.meta,
          version: document.version,
        });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    'umbraloom_recall',
    {
      description:
        'Search archived deliveries, specifications, sources, and knowledge for relevant requirement memory.',
      inputSchema: {
        query: z.string().describe('Search text'),
        includeActive: z
          .boolean()
          .optional()
          .describe('Include active deliveries as well as archived'),
        includeCandidates: z.boolean().optional().describe('Include candidate knowledge entries'),
        limit: z.number().int().positive().optional().describe('Maximum number of hits'),
      },
    },
    async ({ query, includeActive, includeCandidates, limit }) => {
      try {
        const scope = await resolveMcpScope(context);
        return jsonResult(
          await context.runtime.recall.recall(scope.core, query, {
            includeActive,
            includeCandidates,
            limit,
          }),
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    'umbraloom_get_knowledge',
    {
      description: 'Read a durable knowledge entry.',
      inputSchema: {
        knowledgeId: z.string().describe('Knowledge entry ID'),
      },
    },
    async ({ knowledgeId }) => {
      try {
        const scope = await resolveMcpScope(context);
        return jsonResult(await context.runtime.knowledge.get(scope.core, knowledgeId));
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    'umbraloom_list_sources',
    {
      description:
        'List source links, metadata, locators, access hints, and snapshot availability for a delivery.',
      inputSchema: {
        deliveryId: z
          .string()
          .optional()
          .describe('Optional delivery ID; defaults to the selected delivery'),
        kind: z.string().optional().describe('Optional source kind filter'),
        provider: z.string().optional().describe('Optional source provider filter'),
      },
    },
    async ({ deliveryId, kind, provider }) => {
      try {
        const scope = await resolveMcpScope(context, deliveryId);
        if (!scope.deliveryId) {
          throw new EngineError(
            'NO_SELECTED_DELIVERY',
            'No delivery is selected for the current project.',
            'Run `umbraloom delivery use <delivery-id>` or pass deliveryId.',
          );
        }
        const sources = (
          await context.runtime.sources.listForDelivery(scope.core, scope.deliveryId)
        )
          .filter((source) => kind === undefined || source.kind === kind)
          .filter((source) => provider === undefined || source.provider === provider);
        return jsonResult({ sources: sources.map(sourceSummary) });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    'umbraloom_get_source',
    {
      description:
        'Read one source with its provider, locator, access hint, metadata, snapshots, and optional snapshot content.',
      inputSchema: {
        sourceId: z.string().describe('Source ID from umbraloom_context or umbraloom_list_sources'),
        version: z.number().int().positive().optional().describe('Optional snapshot version'),
        includeContent: z
          .boolean()
          .optional()
          .describe('Include the requested or latest snapshot text'),
      },
    },
    async ({ sourceId, version, includeContent }) => {
      try {
        const scope = await resolveMcpScope(context);
        const source = await context.runtime.sources.get(scope.core, sourceId);
        const snapshots = await context.runtime.sources.listSnapshots(scope.core, sourceId);
        const requestedVersion =
          version ?? (source.currentVersion > 0 ? source.currentVersion : null);
        const snapshot = requestedVersion
          ? await context.runtime.sources.getSnapshot(scope.core, sourceId, requestedVersion)
          : null;
        return jsonResult({
          source: sourceSummary(source),
          snapshots: snapshots.map((item) => ({
            version: item.version,
            title: item.title,
            contentHash: item.contentHash,
            mimeType: item.mimeType,
            capturedAt: item.capturedAt,
            ...(includeContent ? { content: item.content } : {}),
          })),
          ...(includeContent && snapshot ? { content: snapshot.content } : {}),
        });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  return server;
}

export async function startUmbraloomMcpServer(context: CommandContext): Promise<void> {
  const server = createUmbraloomMcpServer(context);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

async function resolveMcpScope(
  context: CommandContext,
  explicitDeliveryId?: string,
): Promise<McpScope> {
  const project = await context.runtime.projectRegistry.getProjectPointer(context.cwd);
  const core = project
    ? await context.runtime.coreRegistry.resolveCoreById(project.pointer.coreId)
    : await context.runtime.coreRegistry.resolveCore();
  const projectId = project?.pointer.projectId ?? null;
  let deliveryId = explicitDeliveryId;
  if (!deliveryId) {
    const selected = await context.runtime.deliverySelection.current(core, projectId);
    deliveryId = selected?.id;
  }
  if (deliveryId) {
    await context.runtime.deliveries.get(core, deliveryId);
  }
  return { core, projectId, deliveryId: deliveryId ?? null };
}

function coreSummary(core: CoreHandle): { id: string; name: string } {
  return { id: core.manifest.id, name: core.manifest.name };
}

function specBelongsToDelivery(
  spec: SpecMeta,
  deliveryId: string,
  projectIds: readonly string[],
): boolean {
  return spec.scope.type === 'delivery'
    ? spec.scope.deliveryId === deliveryId
    : projectIds.includes(spec.scope.projectId);
}

function sourceSummary(source: Source) {
  return {
    id: source.id,
    title: source.title,
    description: source.description,
    kind: source.kind,
    provider: source.provider,
    locator: source.locator,
    accessHint: source.accessHint,
    scope: source.scope,
    metadata: source.metadata,
    currentVersion: source.currentVersion,
    hasSnapshot: source.currentVersion > 0,
    updatedAt: source.updatedAt,
  };
}

function taskSummary(task: Task) {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    kind: task.kind,
    projectId: task.projectId,
    stageId: task.stageId,
    specKinds: task.specKinds,
    specKindMode: task.specKindMode,
    status: task.status,
  };
}

function jsonResult(value: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
  };
}

function errorResult(error: unknown) {
  const message =
    error instanceof EngineError
      ? `${error.message}${error.hint ? `\nHint: ${error.hint}` : ''}`
      : error instanceof Error
        ? error.message
        : String(error);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: message }],
  };
}
