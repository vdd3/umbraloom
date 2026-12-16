/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import type { DeliveryRegistry } from '../delivery/delivery-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import { ensureValidId, nextAvailableId, slugify } from '../ids';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  taskPath,
  taskSchema,
  type CreateTaskInput,
  type Task,
  type TaskStatus,
} from './task-schema';

export interface TaskServiceOptions {
  deliveries: DeliveryRegistry;
  events: EventLog;
  clock: Clock;
}

export interface ListTasksFilter {
  deliveryId?: string | undefined;
  projectId?: string | undefined;
  status?: TaskStatus | undefined;
  stageId?: string | undefined;
  kind?: string | undefined;
}

export class TaskService {
  constructor(private readonly options: TaskServiceOptions) {}

  async create(core: CoreHandle, input: CreateTaskInput): Promise<Task> {
    const deliveryId = ensureValidId(input.deliveryId, 'Delivery ID');
    const title = input.title.trim();
    const kind = input.kind.trim();
    if (!title) {
      throw new EngineError('TASK_INVALID', 'Task title must not be empty.');
    }
    if (!kind) {
      throw new EngineError('TASK_INVALID', 'Task kind must not be empty.');
    }

    const delivery = await this.options.deliveries.get(core, deliveryId);
    if (delivery.status !== 'active') {
      throw new EngineError(
        'DELIVERY_NOT_ACTIVE',
        `Delivery "${delivery.id}" is ${delivery.status}; new tasks cannot be created for it.`,
      );
    }
    const projectId = input.projectId ?? null;
    if (projectId !== null) {
      ensureValidId(projectId, 'Project ID');
      if (!delivery.projectIds.includes(projectId)) {
        throw new EngineError(
          'TASK_INVALID',
          `Task project "${projectId}" is not part of delivery "${delivery.id}".`,
        );
      }
    }

    const explicitId = input.id ? ensureValidId(input.id, 'Task ID') : null;
    return core.locks.withLock('tasks', async () => {
      const usedIds = new Set(
        (await core.storage.list('tasks'))
          .filter((entry) => entry.type === 'directory')
          .map((entry) => entry.name),
      );
      let taskId: string;
      if (explicitId) {
        if (usedIds.has(explicitId)) {
          throw new EngineError(
            'TASK_ID_CONFLICT',
            `Task ID "${explicitId}" already exists in Core "${core.manifest.id}".`,
          );
        }
        taskId = explicitId;
      } else {
        taskId = nextAvailableId(slugify(title, 'task'), usedIds);
      }

      const now = this.options.clock.now().toISOString();
      const task: Task = {
        schemaVersion: 1,
        id: taskId,
        deliveryId,
        projectId,
        title,
        description: input.description?.trim() ?? '',
        kind,
        stageId: input.stageId ?? null,
        specKinds: [...(input.specKinds ?? [])],
        specKindMode: input.specKindMode ?? 'all',
        status: 'open',
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };
      await core.storage.write(taskPath(taskId), stringifyYaml(task));
      await this.options.events.append(core, {
        type: 'task.created',
        deliveryId,
        payload: {
          taskId,
          kind,
          projectId,
          stageId: task.stageId,
          specKinds: task.specKinds,
          specKindMode: task.specKindMode,
        },
      });
      return task;
    });
  }

  async get(core: CoreHandle, taskId: string): Promise<Task> {
    ensureValidId(taskId, 'Task ID');
    const content = await core.storage.read(taskPath(taskId));
    if (content === null) {
      throw new EngineError(
        'TASK_NOT_FOUND',
        `Task "${taskId}" was not found in Core "${core.manifest.id}".`,
        'Run `umbraloom task list` to see tasks.',
      );
    }
    const task = parseYamlWithSchema(content, taskSchema, `Task "${taskId}"`, 'TASK_INVALID');
    if (task.id !== taskId) {
      throw new EngineError(
        'TASK_INVALID',
        `Task record "${taskId}" declares a different ID "${task.id}".`,
      );
    }
    return task;
  }

  async list(core: CoreHandle, filter: ListTasksFilter = {}): Promise<Task[]> {
    const entries = await core.storage.list('tasks');
    const tasks: Task[] = [];
    for (const entry of entries) {
      if (entry.type !== 'directory') {
        continue;
      }
      const task = await this.get(core, entry.name);
      if (filter.deliveryId && task.deliveryId !== filter.deliveryId) {
        continue;
      }
      if (filter.projectId && task.projectId !== filter.projectId) {
        continue;
      }
      if (filter.status && task.status !== filter.status) {
        continue;
      }
      if (filter.stageId && task.stageId !== filter.stageId) {
        continue;
      }
      if (filter.kind && task.kind !== filter.kind) {
        continue;
      }
      tasks.push(task);
    }
    return tasks.sort(
      (left, right) =>
        left.status.localeCompare(right.status) ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.id.localeCompare(right.id),
    );
  }

  async complete(core: CoreHandle, taskId: string): Promise<Task> {
    return this.transition(core, taskId, 'done', 'complete');
  }

  async cancel(core: CoreHandle, taskId: string): Promise<Task> {
    return this.transition(core, taskId, 'cancelled', 'cancel');
  }

  private async transition(
    core: CoreHandle,
    taskId: string,
    status: Exclude<TaskStatus, 'open'>,
    action: string,
  ): Promise<Task> {
    ensureValidId(taskId, 'Task ID');
    return core.locks.withLock('tasks', async () => {
      const task = await this.get(core, taskId);
      if (task.status !== 'open') {
        throw new EngineError(
          'TASK_INVALID_STATE',
          `Task "${task.id}" is ${task.status}; it must be open to ${action}.`,
        );
      }
      const now = this.options.clock.now().toISOString();
      const updated: Task = {
        ...task,
        status,
        completedAt: status === 'done' ? now : null,
        updatedAt: now,
      };
      await core.storage.write(taskPath(taskId), stringifyYaml(updated));
      await this.options.events.append(core, {
        type: status === 'done' ? 'task.completed' : 'task.cancelled',
        deliveryId: task.deliveryId,
        payload: { taskId },
      });
      return updated;
    });
  }
}
