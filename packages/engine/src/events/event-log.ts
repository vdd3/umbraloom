/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import type { IdGenerator } from '../id-generator';
import { parseJsonLines } from '../jsonl';
import { domainEventSchema, type AppendEventInput, type DomainEvent } from './event-schema';

export interface EventFilter {
  deliveryId?: string | undefined;
  changeId?: string | undefined;
  type?: string | undefined;
}

export const EVENT_LOG_PATH = 'events/event-log.jsonl';

export class EventLog {
  constructor(
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async append(core: CoreHandle, input: AppendEventInput): Promise<DomainEvent> {
    return core.locks.withLock('events', async () => {
      const event: DomainEvent = {
        schemaVersion: 1,
        id: `evt-${this.ids.next()}`,
        type: input.type,
        occurredAt: this.clock.now().toISOString(),
        actor: input.actor ?? null,
        deliveryId: input.deliveryId ?? null,
        changeId: input.changeId ?? null,
        payload: input.payload ?? {},
      };

      await core.storage.append(EVENT_LOG_PATH, `${JSON.stringify(event)}\n`);
      return event;
    });
  }

  async list(core: CoreHandle, filter: EventFilter = {}): Promise<DomainEvent[]> {
    const content = await core.storage.read(EVENT_LOG_PATH);
    if (content === null) {
      return [];
    }

    const events = parseJsonLines(content, domainEventSchema, 'Event log', 'EVENT_LOG_INVALID');
    return events.filter(
      (event) =>
        (filter.deliveryId === undefined || event.deliveryId === filter.deliveryId) &&
        (filter.changeId === undefined || event.changeId === filter.changeId) &&
        (filter.type === undefined || event.type === filter.type),
    );
  }
}
