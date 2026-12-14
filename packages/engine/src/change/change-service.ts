/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import type { Delivery } from '../delivery/delivery-schema';
import type { DeliveryRegistry } from '../delivery/delivery-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import { ensureValidId, nextAvailableId, slugify } from '../ids';
import type { SpecScope } from '../spec/spec-schema';
import type { SpecStore } from '../spec/spec-store';
import type { TraceStore } from '../traces/trace-store';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  changeContentHash,
  changeDraftSchema,
  changePath,
  changeSchema,
  type Change,
  type ChangeDraft,
  type ChangeStatus,
  type ChangeTarget,
  type CreateChangeInput,
} from './change-schema';

export interface ChangeServiceOptions {
  deliveries: DeliveryRegistry;
  specs: SpecStore;
  events: EventLog;
  traces: TraceStore;
  clock: Clock;
}

export interface ListChangesFilter {
  deliveryId?: string | undefined;
  status?: ChangeStatus | undefined;
}

interface AppliedTarget {
  target: ChangeTarget;
  specId: string;
  version: number;
  scope: SpecScope;
}

export class ChangeService {
  constructor(private readonly options: ChangeServiceOptions) {}

  async create(core: CoreHandle, input: CreateChangeInput): Promise<Change> {
    ensureValidId(input.deliveryId, 'Delivery ID');
    const parsedDraft = changeDraftSchema.safeParse(input.draft);
    if (!parsedDraft.success) {
      const details = parsedDraft.error.issues
        .map((issue) => {
          const path = issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)';
          return `${path}: ${issue.message}`;
        })
        .join('; ');
      throw new EngineError('CHANGE_INVALID', 'Change draft is invalid.', details);
    }
    const draft = parsedDraft.data;

    return core.locks.withLock(`delivery:${input.deliveryId}`, async () => {
      const delivery = await this.options.deliveries.get(core, input.deliveryId);
      if (delivery.status !== 'active') {
        throw new EngineError(
          'DELIVERY_NOT_ACTIVE',
          `Delivery "${delivery.id}" is ${delivery.status}; new changes cannot be proposed for it.`,
        );
      }

      await this.validateTargets(core, delivery, draft.targets);
      this.validateTasks(delivery, draft.tasks);

      const explicitId = input.id ? ensureValidId(input.id, 'Change ID') : null;

      return core.locks.withLock('changes', async () => {
        const usedIds = new Set((await core.storage.list('changes')).map((entry) => entry.name));
        let changeId: string;

        if (explicitId) {
          if (usedIds.has(explicitId)) {
            throw new EngineError(
              'CHANGE_ID_CONFLICT',
              `Change ID "${explicitId}" already exists in Core "${core.manifest.id}".`,
              'Use a different --id.',
            );
          }
          changeId = explicitId;
        } else {
          changeId = nextAvailableId(slugify(draft.title, 'change'), usedIds);
        }

        const now = this.options.clock.now().toISOString();
        const change: Change = {
          schemaVersion: 1,
          id: changeId,
          deliveryId: delivery.id,
          title: draft.title,
          description: draft.description,
          status: 'proposed',
          targets: draft.targets,
          tasks: draft.tasks,
          approval: null,
          createdAt: now,
          updatedAt: now,
          appliedAt: null,
          verifiedAt: null,
          archivedAt: null,
        };

        await core.storage.write(changePath(changeId), stringifyYaml(change));
        await this.options.events.append(core, {
          type: 'change.created',
          deliveryId: delivery.id,
          changeId,
          payload: { title: change.title, status: change.status },
        });

        return change;
      });
    });
  }

  async get(core: CoreHandle, changeId: string): Promise<Change> {
    ensureValidId(changeId, 'Change ID');
    const content = await core.storage.read(changePath(changeId));
    if (content === null) {
      throw new EngineError(
        'CHANGE_NOT_FOUND',
        `Change "${changeId}" was not found in Core "${core.manifest.id}".`,
        'Run `umbraloom change list` to see changes.',
      );
    }

    const change = parseYamlWithSchema(
      content,
      changeSchema,
      `Change "${changeId}"`,
      'CHANGE_INVALID',
    );
    if (change.id !== changeId) {
      throw new EngineError(
        'CHANGE_INVALID',
        `Change record "${changeId}" declares a different ID "${change.id}".`,
      );
    }

    return change;
  }

  async list(core: CoreHandle, filter: ListChangesFilter = {}): Promise<Change[]> {
    const entries = await core.storage.list('changes');
    const changes: Change[] = [];

    for (const entry of entries) {
      if (entry.type !== 'directory') {
        continue;
      }
      const change = await this.get(core, entry.name);
      if (filter.deliveryId && change.deliveryId !== filter.deliveryId) {
        continue;
      }
      if (filter.status && change.status !== filter.status) {
        continue;
      }
      changes.push(change);
    }

    return changes.sort(
      (left, right) =>
        right.updatedAt.localeCompare(left.updatedAt) || left.id.localeCompare(right.id),
    );
  }

  async approve(core: CoreHandle, changeId: string, approvedBy: string): Promise<Change> {
    const approver = approvedBy.trim();
    if (!approver) {
      throw new EngineError('INVALID_INPUT', 'The approver must not be empty.');
    }

    return this.withChangeLock(core, changeId, async (change) => {
      if (change.status !== 'proposed' && change.status !== 'approved') {
        throw this.invalidState(change, 'approve', 'proposed or approved');
      }

      const now = this.options.clock.now().toISOString();
      const approved: Change = {
        ...change,
        status: 'approved',
        approval: {
          contentHash: changeContentHash(change),
          approvedAt: now,
          approvedBy: approver,
        },
        updatedAt: now,
        appliedAt: null,
        verifiedAt: null,
        archivedAt: null,
      };
      await core.storage.write(changePath(changeId), stringifyYaml(approved));
      await this.options.events.append(core, {
        type: 'change.approved',
        deliveryId: approved.deliveryId,
        changeId: approved.id,
        actor: approver,
        payload: { contentHash: approved.approval?.contentHash ?? '' },
      });

      return approved;
    });
  }

  async apply(core: CoreHandle, changeId: string): Promise<Change> {
    return this.withChangeLock(core, changeId, async (change) => {
      if (change.status !== 'approved') {
        throw this.invalidState(change, 'apply', 'approved');
      }
      this.assertApproved(change);

      const now = this.options.clock.now().toISOString();
      const applied: Change = {
        ...change,
        status: 'applied',
        appliedAt: now,
        updatedAt: now,
      };
      await core.storage.write(changePath(changeId), stringifyYaml(applied));
      await this.options.events.append(core, {
        type: 'change.applied',
        deliveryId: applied.deliveryId,
        changeId: applied.id,
        payload: {},
      });

      return applied;
    });
  }

  async verify(core: CoreHandle, changeId: string): Promise<Change> {
    return this.withChangeLock(core, changeId, async (change) => {
      if (change.status !== 'applied') {
        throw this.invalidState(change, 'verify', 'applied');
      }
      this.assertApproved(change);

      const now = this.options.clock.now().toISOString();
      const verified: Change = {
        ...change,
        status: 'verified',
        verifiedAt: now,
        updatedAt: now,
      };
      await core.storage.write(changePath(changeId), stringifyYaml(verified));
      await this.options.events.append(core, {
        type: 'change.verified',
        deliveryId: verified.deliveryId,
        changeId: verified.id,
        payload: {},
      });

      return verified;
    });
  }

  async archive(core: CoreHandle, changeId: string): Promise<Change> {
    return this.withChangeLock(core, changeId, async (change) => {
      if (change.status !== 'verified') {
        throw this.invalidState(change, 'archive', 'verified');
      }
      this.assertApproved(change);

      const delivery = await this.options.deliveries.get(core, change.deliveryId);
      const appliedTargets: AppliedTarget[] = [];

      await core.locks.withLock('specs', async () => {
        await this.validateTargets(core, delivery, change.targets);

        for (const target of change.targets) {
          if (target.action === 'add') {
            const document = await this.options.specs.add(core, {
              id: target.specId,
              title: target.title,
              kind: target.kind,
              scope: target.scope,
              content: target.content,
              changeId: change.id,
            });
            appliedTargets.push({
              target,
              specId: target.specId,
              version: document.version.version,
              scope: document.meta.scope,
            });
            continue;
          }

          const document = await this.options.specs.update(core, {
            id: target.specId,
            content: target.content,
            changeId: change.id,
          });
          appliedTargets.push({
            target,
            specId: target.specId,
            version: document.version.version,
            scope: document.meta.scope,
          });
        }
      });

      const now = this.options.clock.now().toISOString();
      const archived: Change = {
        ...change,
        status: 'archived',
        archivedAt: now,
        updatedAt: now,
      };
      await core.storage.write(changePath(changeId), stringifyYaml(archived));

      await this.options.events.append(core, {
        type: 'change.archived',
        deliveryId: archived.deliveryId,
        changeId: archived.id,
        payload: {
          specs: appliedTargets.map(({ specId, target, version }) => ({
            specId,
            action: target.action,
            version,
          })),
        },
      });

      for (const { specId, target, version } of appliedTargets) {
        await this.options.events.append(core, {
          type: 'spec.version.created',
          deliveryId: archived.deliveryId,
          changeId: archived.id,
          payload: { specId, action: target.action, version },
        });
      }

      const links = [
        {
          from: { kind: 'change' as const, id: archived.id },
          relation: 'belongs-to',
          to: { kind: 'delivery' as const, id: archived.deliveryId },
        },
        ...appliedTargets.flatMap(({ specId, scope }) => [
          {
            from: { kind: 'change' as const, id: archived.id },
            relation: 'changes',
            to: { kind: 'spec' as const, id: specId },
          },
          {
            from: { kind: 'spec' as const, id: specId },
            relation: 'scoped-to',
            to:
              scope.type === 'delivery'
                ? { kind: 'delivery' as const, id: scope.deliveryId }
                : { kind: 'project' as const, id: scope.projectId },
          },
        ]),
      ];
      await this.options.traces.append(core, links);

      return archived;
    });
  }

  private async withChangeLock(
    core: CoreHandle,
    changeId: string,
    operation: (change: Change) => Promise<Change>,
  ): Promise<Change> {
    const initial = await this.get(core, changeId);
    return core.locks.withLock(`delivery:${initial.deliveryId}`, async () => {
      const change = await this.get(core, changeId);
      return operation(change);
    });
  }

  private assertApproved(change: Change): void {
    if (!change.approval) {
      throw new EngineError(
        'CHANGE_APPROVAL_REQUIRED',
        `Change "${change.id}" has not been approved.`,
        'Run `umbraloom change approve <change-id>` first.',
      );
    }

    if (change.approval.contentHash !== changeContentHash(change)) {
      throw new EngineError(
        'CHANGE_APPROVAL_MISMATCH',
        `Change "${change.id}" changed after approval.`,
        'Re-run `umbraloom change approve <change-id>` after reviewing the updated change.',
      );
    }
  }

  private invalidState(change: Change, action: string, expected: string): EngineError {
    return new EngineError(
      'CHANGE_INVALID_STATE',
      `Change "${change.id}" is "${change.status}"; it must be ${expected} to ${action}.`,
    );
  }

  private async validateTargets(
    core: CoreHandle,
    delivery: Delivery,
    targets: readonly ChangeTarget[],
  ): Promise<void> {
    const seen = new Set<string>();

    for (const target of targets) {
      if (seen.has(target.specId)) {
        throw new EngineError(
          'CHANGE_INVALID',
          `Change targets spec "${target.specId}" more than once.`,
        );
      }
      seen.add(target.specId);

      if (target.action === 'add') {
        this.assertScopeInDelivery(delivery, target.scope);
        if (await this.options.specs.getMeta(core, target.specId)) {
          throw new EngineError(
            'SPEC_ALREADY_EXISTS',
            `Spec "${target.specId}" already exists; use an "update" target instead.`,
          );
        }
        continue;
      }

      const meta = await this.options.specs.getMeta(core, target.specId);
      if (!meta) {
        throw new EngineError(
          'SPEC_NOT_FOUND',
          `Spec "${target.specId}" was not found; use an "add" target instead.`,
        );
      }
      this.assertScopeInDelivery(delivery, meta.scope);
      if (meta.currentVersion !== target.baseVersion) {
        throw new EngineError(
          'SPEC_VERSION_CONFLICT',
          `Spec "${target.specId}" is at version ${meta.currentVersion}, but this change is based on version ${target.baseVersion}.`,
          'Rebase the change on the current spec version and re-approve it.',
        );
      }
    }
  }

  private assertScopeInDelivery(delivery: Delivery, scope: SpecScope): void {
    if (scope.type === 'delivery') {
      if (scope.deliveryId !== delivery.id) {
        throw new EngineError(
          'CHANGE_INVALID',
          `Spec scope points to delivery "${scope.deliveryId}", not the change's delivery "${delivery.id}".`,
        );
      }
      return;
    }

    if (!delivery.projectIds.includes(scope.projectId)) {
      throw new EngineError(
        'CHANGE_INVALID',
        `Spec scope points to project "${scope.projectId}", which is not part of delivery "${delivery.id}".`,
      );
    }
  }

  private validateTasks(delivery: Delivery, tasks: ChangeDraft['tasks']): void {
    const ids = new Set<string>();
    for (const task of tasks) {
      if (ids.has(task.id)) {
        throw new EngineError('CHANGE_INVALID', `Task ID "${task.id}" is used more than once.`);
      }
      ids.add(task.id);
      if (task.projectId && !delivery.projectIds.includes(task.projectId)) {
        throw new EngineError(
          'CHANGE_INVALID',
          `Task "${task.id}" points to project "${task.projectId}", which is not part of delivery "${delivery.id}".`,
        );
      }
    }
  }
}
