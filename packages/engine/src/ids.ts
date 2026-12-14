/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { EngineError } from './errors';

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const idSchema = z
  .string()
  .regex(ID_PATTERN, 'Expected a lowercase ID made of letters, digits, and hyphens.');

export function isValidId(value: string): boolean {
  return ID_PATTERN.test(value);
}

export function ensureValidId(value: string, label: string): string {
  if (!isValidId(value)) {
    throw new EngineError(
      'INVALID_INPUT',
      `${label} "${value}" is invalid.`,
      'Use lowercase letters, digits, and hyphens, starting with a letter or digit.',
    );
  }

  return value;
}

export function slugify(value: string, fallback: string): string {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 64);

  return trimHyphens(slug) || fallback;
}

function trimHyphens(value: string): string {
  let start = 0;
  let end = value.length;

  while (start < end && value.charCodeAt(start) === 45) {
    start += 1;
  }
  while (end > start && value.charCodeAt(end - 1) === 45) {
    end -= 1;
  }

  return value.slice(start, end);
}

export function nextAvailableId(base: string, used: ReadonlySet<string>): string {
  if (!used.has(base)) {
    return base;
  }

  let suffix = 2;
  while (used.has(`${base}-${suffix}`)) {
    suffix += 1;
  }

  return `${base}-${suffix}`;
}
