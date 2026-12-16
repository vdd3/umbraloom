/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ChangeService } from '../change/change-service';
import type { Clock } from '../clock';
import type { CoreHandle } from '../core/core-registry';
import type { DeliveryRegistry } from '../delivery/delivery-registry';
import { EngineError } from '../errors';
import type { EventLog } from '../events/event-log';
import type { IdGenerator } from '../id-generator';
import { ensureValidId } from '../ids';
import { parseYamlWithSchema, stringifyYaml } from '../yaml';
import {
  evidencePath,
  evidenceSchema,
  type AddEvidenceInput,
  type Evidence,
} from './evidence-schema';

export interface EvidenceStoreOptions {
  deliveries: DeliveryRegistry;
  changes: ChangeService;
  events: EventLog;
  ids: IdGenerator;
  clock: Clock;
}

export interface EvidenceFilter {
  deliveryId?: string | undefined;
  changeId?: string | undefined;
  kind?: string | undefined;
}

export class EvidenceStore {
  constructor(private readonly options: EvidenceStoreOptions) {}

  async add(core: CoreHandle, input: AddEvidenceInput): Promise<Evidence> {
    const deliveryId = ensureValidId(input.deliveryId, 'Delivery ID');
    const summary = input.summary.trim();
    const kind = (input.kind ?? 'test').trim();
    if (!summary) {
      throw new EngineError('EVIDENCE_INVALID', 'Evidence summary must not be empty.');
    }
    if (!kind) {
      throw new EngineError('EVIDENCE_INVALID', 'Evidence kind must not be empty.');
    }

    return core.locks.withLock('evidence', async () => {
      const delivery = await this.options.deliveries.get(core, deliveryId);
      if (delivery.status !== 'active') {
        throw new EngineError(
          'DELIVERY_NOT_ACTIVE',
          `Delivery "${delivery.id}" is ${delivery.status}; verification evidence cannot be added.`,
        );
      }

      const changeId = input.changeId ? ensureValidId(input.changeId, 'Change ID') : null;
      if (changeId) {
        const change = await this.options.changes.get(core, changeId);
        if (change.deliveryId !== delivery.id) {
          throw new EngineError(
            'EVIDENCE_INVALID',
            `Change "${changeId}" belongs to delivery "${change.deliveryId}", not "${delivery.id}".`,
          );
        }
      }

      const evidence: Evidence = {
        schemaVersion: 1,
        id: `evd-${this.options.ids.next()}`,
        deliveryId: delivery.id,
        changeId,
        kind,
        summary,
        command: input.command?.trim() ?? '',
        url: input.url?.trim() ?? '',
        metadata: input.metadata ?? {},
        createdAt: this.options.clock.now().toISOString(),
      };
      await core.storage.write(evidencePath(evidence.id), stringifyYaml(evidence));
      await this.options.events.append(core, {
        type: 'evidence.recorded',
        deliveryId: evidence.deliveryId,
        changeId: evidence.changeId ?? undefined,
        payload: {
          evidenceId: evidence.id,
          kind: evidence.kind,
        },
      });
      return evidence;
    });
  }

  async get(core: CoreHandle, evidenceId: string): Promise<Evidence> {
    ensureValidId(evidenceId, 'Evidence ID');
    const content = await core.storage.read(evidencePath(evidenceId));
    if (content === null) {
      throw new EngineError(
        'EVIDENCE_NOT_FOUND',
        `Evidence "${evidenceId}" was not found in Core "${core.manifest.id}".`,
      );
    }
    const evidence = parseYamlWithSchema(
      content,
      evidenceSchema,
      `Evidence "${evidenceId}"`,
      'EVIDENCE_INVALID',
    );
    if (evidence.id !== evidenceId) {
      throw new EngineError(
        'EVIDENCE_INVALID',
        `Evidence record "${evidenceId}" declares a different ID "${evidence.id}".`,
      );
    }
    return evidence;
  }

  async list(core: CoreHandle, filter: EvidenceFilter = {}): Promise<Evidence[]> {
    const entries = await core.storage.list('evidence');
    const evidence: Evidence[] = [];
    for (const entry of entries) {
      if (entry.type !== 'file' || !entry.name.endsWith('.yaml')) {
        continue;
      }
      const item = await this.get(core, entry.name.slice(0, -'.yaml'.length));
      if (
        (filter.deliveryId === undefined || item.deliveryId === filter.deliveryId) &&
        (filter.changeId === undefined || item.changeId === filter.changeId) &&
        (filter.kind === undefined || item.kind === filter.kind)
      ) {
        evidence.push(item);
      }
    }
    return evidence.sort(
      (left, right) =>
        left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
    );
  }
}
