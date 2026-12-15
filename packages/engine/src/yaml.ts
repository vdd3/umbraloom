/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { parse, stringify } from 'yaml';
import type { ZodType } from 'zod';
import { EngineError, type EngineErrorCode } from './errors';

export function parseYamlWithSchema<T>(
  content: string,
  schema: ZodType<T>,
  source: string,
  code: EngineErrorCode,
): T {
  let value: unknown;

  try {
    value = parse(content);
  } catch (error) {
    throw new EngineError(
      code,
      `${source} is not valid YAML.`,
      error instanceof Error ? error.message : undefined,
    );
  }

  return validate(value, schema, source, code);
}

export function parseJsonWithSchema<T>(
  content: string,
  schema: ZodType<T>,
  source: string,
  code: EngineErrorCode,
): T {
  let value: unknown;

  try {
    value = JSON.parse(content);
  } catch (error) {
    throw new EngineError(
      code,
      `${source} is not valid JSON.`,
      error instanceof Error ? error.message : undefined,
    );
  }

  return validate(value, schema, source, code);
}

export function stringifyYaml(value: unknown): string {
  return stringify(value);
}

function validate<T>(value: unknown, schema: ZodType<T>, source: string, code: EngineErrorCode): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path = issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)';
        return `${path}: ${issue.message}`;
      })
      .join('; ');

    throw new EngineError(code, `${source} does not match the expected schema.`, details);
  }

  return result.data;
}
