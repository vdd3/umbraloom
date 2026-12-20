/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import type { KnowledgeStore } from '../knowledge/knowledge-store';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  BUSINESS_LOGIC_DIRECTORY,
  businessLogicVersionPath,
  businessLogicVersionSchema,
  type BusinessLogicDelta,
  type BusinessLogicVersion,
  type BusinessRule,
} from './business-schema';

export interface BusinessLogicServiceOptions {
  clock: Clock;
  events?: EventLog | undefined;
  knowledge?: KnowledgeStore | undefined;
}

export class BusinessLogicService {
  constructor(private readonly options: BusinessLogicServiceOptions) {}

  async current(core: CoreHandle): Promise<BusinessLogicVersion | null> {
    const versions = await this.readVersions(core);
    return versions.at(-1) ?? null;
  }

  async history(core: CoreHandle): Promise<BusinessLogicVersion[]> {
    return this.readVersions(core);
  }

  async apply(core: CoreHandle, delta: BusinessLogicDelta): Promise<BusinessLogicVersion> {
    return core.locks.withLock('business', async () => {
      const current = await this.current(core);
      if (current === null) {
        if (delta.baseVersion !== null) {
          throw this.baseVersionConflict(delta.baseVersion, null);
        }
      } else if (delta.baseVersion !== current.version) {
        throw this.baseVersionConflict(delta.baseVersion, current.version);
      }

      await this.assertProjectsExist(core, delta.projectIds);
      const rules = new Map<string, BusinessRule>(
        (current?.rules ?? []).map((rule) => [rule.id, rule]),
      );
      const projectIds = new Set(current?.projectIds ?? []);
      for (const projectId of delta.projectIds) {
        projectIds.add(projectId);
      }

      for (const operation of delta.operations) {
        if (operation.op === 'add') {
          if (rules.has(operation.rule.id)) {
            throw new EngineError(
              'BUSINESS_RULE_ID_CONFLICT',
              `Business rule "${operation.rule.id}" already exists.`,
              'Use an update operation to change an existing rule.',
            );
          }
          await this.assertProjectsExist(core, operation.rule.projectIds);
          rules.set(operation.rule.id, operation.rule);
          continue;
        }

        if (operation.op === 'update') {
          const currentRule = rules.get(operation.ruleId);
          if (!currentRule) {
            throw new EngineError(
              'BUSINESS_RULE_NOT_FOUND',
              `Business rule "${operation.ruleId}" was not found.`,
              'Use an add operation to create a new rule.',
            );
          }
          if (operation.projectIds !== undefined) {
            await this.assertProjectsExist(core, operation.projectIds);
          }
          rules.set(operation.ruleId, {
            ...currentRule,
            ...(operation.kind === undefined ? {} : { kind: operation.kind }),
            ...(operation.title === undefined ? {} : { title: operation.title }),
            ...(operation.content === undefined ? {} : { content: operation.content }),
            ...(operation.summary === undefined ? {} : { summary: operation.summary }),
            ...(operation.projectIds === undefined ? {} : { projectIds: operation.projectIds }),
          });
          continue;
        }

        if (!rules.has(operation.ruleId)) {
          throw new EngineError(
            'BUSINESS_RULE_NOT_FOUND',
            `Business rule "${operation.ruleId}" was not found.`,
          );
        }
        rules.delete(operation.ruleId);
      }

      const version = (current?.version ?? 0) + 1;
      const next: BusinessLogicVersion = {
        schemaVersion: 1,
        version,
        baseVersion: delta.baseVersion,
        source: delta.source,
        deliveryId: delta.deliveryId,
        projectIds: [...projectIds].sort(),
        createdAt: this.options.clock.now().toISOString(),
        rules: [...rules.values()].sort((left, right) => left.id.localeCompare(right.id)),
      };

      await core.storage.write(
        businessLogicVersionPath(version),
        stringifyYaml(businessLogicVersionSchema.parse(next)),
      );
      await this.options.events?.append(core, {
        type: 'business.versioned',
        deliveryId: delta.deliveryId ?? undefined,
        payload: {
          version,
          baseVersion: delta.baseVersion,
          source: delta.source,
          projectIds: next.projectIds,
          operationCount: delta.operations.length,
        },
      });
      await this.syncKnowledge(core, current, next);
      return next;
    });
  }

  private async syncKnowledge(
    core: CoreHandle,
    previous: BusinessLogicVersion | null,
    next: BusinessLogicVersion,
  ): Promise<void> {
    if (!this.options.knowledge) {
      return;
    }

    for (const rule of next.rules) {
      await this.options.knowledge.upsertBusinessSummary(core, {
        ruleId: rule.id,
        title: rule.title,
        content: rule.summary.trim() || rule.content,
      });
    }

    const nextIds = new Set(next.rules.map((rule) => rule.id));
    for (const rule of previous?.rules ?? []) {
      if (!nextIds.has(rule.id)) {
        await this.options.knowledge.supersedeBusinessSummary(core, rule.id);
      }
    }
  }

  private async readVersions(core: CoreHandle): Promise<BusinessLogicVersion[]> {
    const entries = await core.storage.list(BUSINESS_LOGIC_DIRECTORY);
    const versions: BusinessLogicVersion[] = [];
    for (const entry of entries) {
      if (entry.type !== 'file') {
        continue;
      }
      const match = /^v(\d+)\.yaml$/.exec(entry.name);
      if (!match) {
        continue;
      }
      const version = Number(match[1]);
      const content = await core.storage.read(businessLogicVersionPath(version));
      if (content === null) {
        continue;
      }
      versions.push(
        parseYamlWithSchema(
          content,
          businessLogicVersionSchema,
          `Business logic version ${version}`,
          'BUSINESS_LOGIC_INVALID',
        ),
      );
    }
    return versions.sort((left, right) => left.version - right.version);
  }

  private async assertProjectsExist(
    core: CoreHandle,
    projectIds: readonly string[],
  ): Promise<void> {
    if (projectIds.length === 0) {
      return;
    }
    const existing = new Set(
      (await core.storage.list('projects'))
        .filter((entry) => entry.type === 'directory')
        .map((entry) => entry.name),
    );
    for (const projectId of projectIds) {
      if (!existing.has(projectId)) {
        throw new EngineError(
          'BUSINESS_PROJECT_NOT_FOUND',
          `Project "${projectId}" was not found in Core "${core.manifest.id}".`,
        );
      }
    }
  }

  private baseVersionConflict(requested: number | null, current: number | null): EngineError {
    return new EngineError(
      'BUSINESS_BASE_VERSION_CONFLICT',
      `Business logic base version ${requested ?? '(none)'} does not match the current version ${current ?? '(none)'}.`,
      'Read the current business logic again and regenerate the delta.',
    );
  }
}
