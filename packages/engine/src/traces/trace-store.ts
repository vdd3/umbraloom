/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import type { IdGenerator } from '../id-generator';
import { parseJsonLines } from '../jsonl';
import {
  traceLinkSchema,
  type AppendTraceLinkInput,
  type TraceEntity,
  type TraceLink,
} from './trace-schema';

export interface TraceFilter {
  from?: TraceEntity | undefined;
  to?: TraceEntity | undefined;
  relation?: string | undefined;
}

export const TRACE_LOG_PATH = 'traces/links.jsonl';

export class TraceStore {
  constructor(
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async append(core: CoreHandle, inputs: readonly AppendTraceLinkInput[]): Promise<TraceLink[]> {
    if (inputs.length === 0) {
      return [];
    }

    return core.locks.withLock('traces', async () => {
      const createdAt = this.clock.now().toISOString();
      const links = inputs.map((input): TraceLink => ({
        schemaVersion: 1,
        id: `trace-${this.ids.next()}`,
        from: input.from,
        relation: input.relation,
        to: input.to,
        createdAt,
      }));
      await core.storage.append(
        TRACE_LOG_PATH,
        links.map((link) => `${JSON.stringify(link)}\n`).join(''),
      );
      return links;
    });
  }

  async list(core: CoreHandle, filter: TraceFilter = {}): Promise<TraceLink[]> {
    const content = await core.storage.read(TRACE_LOG_PATH);
    if (content === null) {
      return [];
    }

    const links = parseJsonLines(content, traceLinkSchema, 'Trace log', 'TRACE_LOG_INVALID');
    return links.filter(
      (link) =>
        (filter.from === undefined ||
          (link.from.kind === filter.from.kind && link.from.id === filter.from.id)) &&
        (filter.to === undefined ||
          (link.to.kind === filter.to.kind && link.to.id === filter.to.id)) &&
        (filter.relation === undefined || link.relation === filter.relation),
    );
  }
}
