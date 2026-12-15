/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

export function yamlString(value: string): string {
  return JSON.stringify(value);
}

export function commandSkillName(commandId: string): string {
  return `umbraloom-${commandId}`;
}
