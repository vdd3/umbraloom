/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { contentHash, type CoreFileSnapshot } from './core-file-snapshot';

export interface CoreSyncConflict {
  readonly path: string;
  readonly baseHash: string | null;
  readonly localHash: string | null;
  readonly remoteHash: string | null;
  readonly local: string | null;
  readonly remote: string | null;
}

export interface CoreSyncMergeResult {
  readonly merged: Map<string, string>;
  readonly conflicts: readonly CoreSyncConflict[];
}

const APPEND_ONLY_LOGS = new Set(['events/event-log.jsonl', 'traces/links.jsonl']);

export function mergeCoreSnapshots(
  base: Readonly<Record<string, string>>,
  local: CoreFileSnapshot,
  remote: CoreFileSnapshot,
): CoreSyncMergeResult {
  const merged = new Map<string, string>();
  const conflicts: CoreSyncConflict[] = [];
  const paths = new Set<string>([...Object.keys(base), ...local.keys(), ...remote.keys()]);

  for (const path of [...paths].sort()) {
    const baseHash = base[path] ?? null;
    const localContent = local.get(path) ?? null;
    const remoteContent = remote.get(path) ?? null;
    const localHash = localContent === null ? null : contentHash(localContent);
    const remoteHash = remoteContent === null ? null : contentHash(remoteContent);
    const localChanged = localHash !== baseHash;
    const remoteChanged = remoteHash !== baseHash;

    if (!localChanged && !remoteChanged) {
      if (localContent !== null) {
        merged.set(path, localContent);
      }
      continue;
    }

    if (localChanged && !remoteChanged) {
      if (localContent !== null) {
        merged.set(path, localContent);
      }
      continue;
    }

    if (!localChanged && remoteChanged) {
      if (remoteContent !== null) {
        merged.set(path, remoteContent);
      }
      continue;
    }

    if (localHash === remoteHash) {
      if (localContent !== null) {
        merged.set(path, localContent);
      }
      continue;
    }

    if (APPEND_ONLY_LOGS.has(path) && localContent !== null && remoteContent !== null) {
      const logMerge = mergeAppendOnlyLog(localContent, remoteContent);
      if (logMerge !== null) {
        merged.set(path, logMerge);
        continue;
      }
    }

    conflicts.push({
      path,
      baseHash,
      localHash,
      remoteHash,
      local: localContent,
      remote: remoteContent,
    });
  }

  return { merged, conflicts };
}

export function conflictFileContent(local: string | null, remote: string | null): string {
  const localSection = local === null ? '' : ensureTrailingNewline(local);
  const remoteSection = remote === null ? '' : ensureTrailingNewline(remote);
  return ['<<<<<<< local', localSection + '=======', remoteSection + '>>>>>>> remote', ''].join(
    '\n',
  );
}

export function hasConflictMarkers(content: string): boolean {
  return content
    .split(/\r?\n/)
    .some(
      (line) =>
        line.startsWith('<<<<<<< ') ||
        line.startsWith('||||||| ') ||
        line.startsWith('>>>>>>> ') ||
        line === '=======',
    );
}

function ensureTrailingNewline(content: string): string {
  return content.endsWith('\n') ? content : `${content}\n`;
}

interface LogRecord {
  readonly id: string;
  readonly timestamp: string;
  readonly line: string;
}

function mergeAppendOnlyLog(localContent: string, remoteContent: string): string | null {
  const localLines = contentLines(localContent);
  const remoteLines = contentLines(remoteContent);
  if (localLines === null || remoteLines === null) {
    return null;
  }

  let prefixLength = 0;
  while (
    prefixLength < localLines.length &&
    prefixLength < remoteLines.length &&
    localLines[prefixLength] === remoteLines[prefixLength]
  ) {
    prefixLength += 1;
  }

  const prefix = localLines.slice(0, prefixLength);
  const localTail = localLines.slice(prefixLength);
  const remoteTail = remoteLines.slice(prefixLength);
  if (localTail.length === 0 || remoteTail.length === 0) {
    return null;
  }

  const prefixIds = new Set<string>();
  for (const line of prefix) {
    const record = parseLogLine(line);
    if (!record) {
      return null;
    }
    prefixIds.add(record.id);
  }

  const records = new Map<string, LogRecord>();
  for (const line of [...localTail, ...remoteTail]) {
    const record = parseLogLine(line);
    if (!record) {
      return null;
    }
    const existing = records.get(record.id);
    if (existing) {
      if (existing.line !== record.line) {
        return null;
      }
      continue;
    }
    if (prefixIds.has(record.id)) {
      return null;
    }
    records.set(record.id, record);
  }

  const tail = [...records.values()].sort(
    (left, right) =>
      left.timestamp.localeCompare(right.timestamp) || left.id.localeCompare(right.id),
  );
  return `${[...prefix, ...tail.map((record) => record.line)].join('\n')}\n`;
}

function contentLines(content: string): string[] | null {
  if (content.length === 0) {
    return [];
  }
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines[lines.length - 1] === '') {
    lines.pop();
  }
  if (lines.some((line) => line.length === 0)) {
    return null;
  }
  return lines;
}

function parseLogLine(line: string): LogRecord | null {
  try {
    const value = JSON.parse(line) as { id?: unknown; occurredAt?: unknown; createdAt?: unknown };
    if (typeof value.id !== 'string' || value.id.length === 0) {
      return null;
    }
    const timestamp =
      typeof value.occurredAt === 'string'
        ? value.occurredAt
        : typeof value.createdAt === 'string'
          ? value.createdAt
          : '';
    return { id: value.id, timestamp, line };
  } catch {
    return null;
  }
}
