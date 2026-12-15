/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { EngineError } from '../errors';
import { idSchema } from '../ids';

export const MODULE_MANIFEST_FILE = 'module.yaml';
export const MODULE_STATE_FILE = 'state.yaml';

export const moduleTypeSchema = z.enum([
  'host-adapter',
  'semantic-skill',
  'source-connector',
  'gate',
  'report',
  'storage',
  'other',
]);

export type ModuleType = z.infer<typeof moduleTypeSchema>;

export function isValidModuleVersion(value: string): boolean {
  if (value.length === 0 || value.length > 128) {
    return false;
  }

  const buildIndex = value.indexOf('+');
  const withoutBuild = buildIndex >= 0 ? value.slice(0, buildIndex) : value;
  const build = buildIndex >= 0 ? value.slice(buildIndex + 1) : null;
  if (build !== null && !isIdentifierList(build, false)) {
    return false;
  }

  const prereleaseIndex = withoutBuild.indexOf('-');
  const core = prereleaseIndex >= 0 ? withoutBuild.slice(0, prereleaseIndex) : withoutBuild;
  const prerelease = prereleaseIndex >= 0 ? withoutBuild.slice(prereleaseIndex + 1) : null;
  if (prerelease !== null && !isIdentifierList(prerelease, true)) {
    return false;
  }

  const coreParts = core.split('.');
  return coreParts.length === 3 && coreParts.every(isCoreNumber);
}

export function ensureValidModuleVersion(value: string): string {
  if (!isValidModuleVersion(value)) {
    throw new EngineError(
      'INVALID_INPUT',
      `Module version "${value}" is invalid.`,
      'Use semantic versioning, for example 1.2.3 or 1.2.3-beta.1.',
    );
  }

  return value;
}

export function isValidCapabilityId(value: string): boolean {
  if (value.length === 0 || value.length > 128) {
    return false;
  }

  const segments = value.split('.');
  if (segments.some((segment) => !isCapabilitySegment(segment))) {
    return false;
  }

  return true;
}

export function compareModuleVersions(left: string, right: string): number {
  const leftVersion = parseModuleVersion(left);
  const rightVersion = parseModuleVersion(right);
  if (!leftVersion || !rightVersion) {
    throw new EngineError(
      'INVALID_INPUT',
      'Cannot compare invalid module versions.',
      `Versions: "${left}", "${right}".`,
    );
  }

  for (const key of ['major', 'minor', 'patch'] as const) {
    if (leftVersion[key] !== rightVersion[key]) {
      return leftVersion[key] > rightVersion[key] ? 1 : -1;
    }
  }

  return comparePrerelease(leftVersion.prerelease, rightVersion.prerelease);
}

export const moduleVersionSchema = z
  .string()
  .refine(isValidModuleVersion, 'Expected a semantic version such as 1.2.3.');

export const capabilityIdSchema = z
  .string()
  .refine(isValidCapabilityId, 'Expected a lowercase dot-separated capability ID.');

export const moduleCapabilitySchema = z.object({
  id: capabilityIdSchema,
  description: z.string().min(1),
});

export type ModuleCapability = z.infer<typeof moduleCapabilitySchema>;

export const moduleManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: idSchema,
    name: z.string().min(1),
    version: moduleVersionSchema,
    type: moduleTypeSchema,
    description: z.string().default(''),
    capabilities: z.array(moduleCapabilitySchema).min(1),
  })
  .superRefine((manifest, context) => {
    const seen = new Set<string>();
    manifest.capabilities.forEach((capability, index) => {
      if (seen.has(capability.id)) {
        context.addIssue({
          code: 'custom',
          path: ['capabilities', index, 'id'],
          message: `Duplicate capability "${capability.id}".`,
        });
      }
      seen.add(capability.id);
    });
  });

export type ModuleManifest = z.infer<typeof moduleManifestSchema>;

export const moduleStateEntrySchema = z.object({
  id: idSchema,
  enabled: z.boolean(),
  activeVersion: moduleVersionSchema,
});

export const moduleStateSchema = z
  .object({
    schemaVersion: z.literal(1),
    modules: z.array(moduleStateEntrySchema),
  })
  .superRefine((state, context) => {
    const seen = new Set<string>();
    state.modules.forEach((entry, index) => {
      if (seen.has(entry.id)) {
        context.addIssue({
          code: 'custom',
          path: ['modules', index, 'id'],
          message: `Duplicate module state for "${entry.id}".`,
        });
      }
      seen.add(entry.id);
    });
  });

export type ModuleStateEntry = z.infer<typeof moduleStateEntrySchema>;
export type ModuleState = z.infer<typeof moduleStateSchema>;

export function moduleManifestPath(moduleId: string, version: string): string {
  return `${moduleId}/${version}/${MODULE_MANIFEST_FILE}`;
}

function isCoreNumber(value: string): boolean {
  if (value.length === 0) {
    return false;
  }
  if (value.length > 1 && value[0] === '0') {
    return false;
  }
  return [...value].every((char) => char >= '0' && char <= '9');
}

function isIdentifierList(value: string, rejectNumericLeadingZeros: boolean): boolean {
  if (value.length === 0) {
    return false;
  }

  return value.split('.').every((identifier) => {
    if (identifier.length === 0) {
      return false;
    }
    if (!isVersionIdentifier(identifier)) {
      return false;
    }
    if (
      rejectNumericLeadingZeros &&
      identifier.length > 1 &&
      identifier[0] === '0' &&
      isNumericIdentifier(identifier)
    ) {
      return false;
    }
    return true;
  });
}

function isVersionIdentifier(value: string): boolean {
  return [...value].every(
    (char) =>
      (char >= '0' && char <= '9') ||
      (char >= 'a' && char <= 'z') ||
      (char >= 'A' && char <= 'Z') ||
      char === '-',
  );
}

function isNumericIdentifier(value: string): boolean {
  return value.length > 0 && [...value].every((char) => char >= '0' && char <= '9');
}

function isCapabilitySegment(value: string): boolean {
  if (value.length === 0 || value[0]! < 'a' || value[0]! > 'z') {
    return false;
  }

  return [...value].every(
    (char) => (char >= 'a' && char <= 'z') || (char >= '0' && char <= '9') || char === '-',
  );
}

interface ParsedModuleVersion {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

function parseModuleVersion(value: string): ParsedModuleVersion | null {
  if (!isValidModuleVersion(value)) {
    return null;
  }

  const buildIndex = value.indexOf('+');
  const withoutBuild = buildIndex >= 0 ? value.slice(0, buildIndex) : value;
  const prereleaseIndex = withoutBuild.indexOf('-');
  const core = prereleaseIndex >= 0 ? withoutBuild.slice(0, prereleaseIndex) : withoutBuild;
  const prerelease = prereleaseIndex >= 0 ? withoutBuild.slice(prereleaseIndex + 1).split('.') : [];
  const [major, minor, patch] = core.split('.').map(Number);

  if (major === undefined || minor === undefined || patch === undefined) {
    return null;
  }

  return { major, minor, patch, prerelease };
}

function comparePrerelease(left: string[], right: string[]): number {
  if (left.length === 0 && right.length === 0) {
    return 0;
  }
  if (left.length === 0) {
    return 1;
  }
  if (right.length === 0) {
    return -1;
  }

  const count = Math.min(left.length, right.length);
  for (let index = 0; index < count; index += 1) {
    const leftIdentifier = left[index]!;
    const rightIdentifier = right[index]!;
    const leftNumeric = isNumericIdentifier(leftIdentifier);
    const rightNumeric = isNumericIdentifier(rightIdentifier);

    if (leftNumeric && rightNumeric) {
      if (leftIdentifier.length !== rightIdentifier.length) {
        return leftIdentifier.length > rightIdentifier.length ? 1 : -1;
      }
      if (leftIdentifier !== rightIdentifier) {
        return leftIdentifier > rightIdentifier ? 1 : -1;
      }
      continue;
    }

    if (leftNumeric !== rightNumeric) {
      return leftNumeric ? -1 : 1;
    }

    if (leftIdentifier !== rightIdentifier) {
      return leftIdentifier > rightIdentifier ? 1 : -1;
    }
  }

  return left.length === right.length ? 0 : left.length > right.length ? 1 : -1;
}
