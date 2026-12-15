/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ZodType } from 'zod';
import type { EngineErrorCode } from './errors';
import { parseJsonWithSchema } from './yaml';

export function parseJsonLines<T>(
  content: string,
  schema: ZodType<T>,
  source: string,
  code: EngineErrorCode,
): T[] {
  const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
  return lines.map((line, index) =>
    parseJsonWithSchema(line, schema, `${source} line ${index + 1}`, code),
  );
}
