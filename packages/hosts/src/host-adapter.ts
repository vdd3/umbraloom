/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HostCommandDefinition } from './commands';
import type { HostSkillDefinition } from './skills';

export interface HostCommandArtifact {
  readonly path: string;
  readonly files: Readonly<Record<string, string>>;
}

export interface HostAdapter {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly rootDirectory: string;
  renderCommands(commands: readonly HostCommandDefinition[]): readonly HostCommandArtifact[];
  renderSkills(skills: readonly HostSkillDefinition[]): readonly HostCommandArtifact[];
  semanticSkillDirectory(moduleId: string): string;
}

export interface HostAdapterSummary {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}
