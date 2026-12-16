/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, posix, resolve, sep } from 'node:path';
import {
  EngineError,
  SEMANTIC_SKILL_FILE,
  assertSemanticSkillName,
  parseSemanticSkillDocument,
  parseYamlWithSchema,
  stringifyYaml,
  type ModuleStore,
} from '@umbraloom/engine';
import { ClaudeCodeHostAdapter } from './claude-code';
import { CodexHostAdapter } from './codex';
import { DeepSeekHarnessHostAdapter } from './deepseek-harness';
import { HOST_COMMANDS } from './commands';
import { QoderHostAdapter } from './qoder';
import type { HostAdapter, HostAdapterSummary } from './host-adapter';
import { HOST_SKILLS } from './skills';
import {
  hostStatePath,
  hostStateSchema,
  type HostState,
  type HostStateDirectory,
} from './host-state';

export interface HostIntegrationServiceOptions {
  moduleStore: ModuleStore;
  adapters?: readonly HostAdapter[] | undefined;
}

export interface InstallHostInput {
  host: string;
  projectPath: string;
  moduleVersions?: Readonly<Record<string, string>> | undefined;
}

interface SemanticSkillSource {
  moduleId: string;
  moduleVersion: string;
  packagePath: string;
}

type DesiredDirectory =
  | {
      kind: 'commands';
      path: string;
      files: Readonly<Record<string, string>>;
    }
  | {
      kind: 'builtin-skill';
      path: string;
      files: Readonly<Record<string, string>>;
    }
  | {
      kind: 'semantic-skill';
      path: string;
      packagePath: string;
      moduleId: string;
      moduleVersion: string;
    };

export class HostIntegrationService {
  private readonly adapters: Map<string, HostAdapter>;

  constructor(private readonly options: HostIntegrationServiceOptions) {
    this.adapters = new Map();
    for (const adapter of options.adapters ?? [
      new ClaudeCodeHostAdapter(),
      new CodexHostAdapter(),
      new QoderHostAdapter(),
      new DeepSeekHarnessHostAdapter(),
    ]) {
      if (this.adapters.has(adapter.id)) {
        throw new EngineError(
          'HOST_CONFLICT',
          `Host adapter "${adapter.id}" is registered more than once.`,
        );
      }
      this.adapters.set(adapter.id, adapter);
    }
  }

  listHosts(): HostAdapterSummary[] {
    return [...this.adapters.values()].map((adapter) => ({
      id: adapter.id,
      name: adapter.name,
      description: adapter.description,
    }));
  }

  getHost(hostId: string): HostAdapter {
    const adapter = this.adapters.get(hostId);
    if (!adapter) {
      throw new EngineError(
        'HOST_NOT_FOUND',
        `Host adapter "${hostId}" is not available.`,
        `Available hosts: ${[...this.adapters.keys()].join(', ') || '(none)'}.`,
      );
    }
    return adapter;
  }

  async install(input: InstallHostInput): Promise<HostState> {
    const adapter = this.getHost(input.host);
    const projectRoot = resolve(input.projectPath);
    const projectStat = await stat(projectRoot).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        throw new EngineError('INVALID_INPUT', `Project path "${projectRoot}" does not exist.`);
      }
      throw error;
    });
    if (!projectStat.isDirectory()) {
      throw new EngineError('INVALID_INPUT', `Project path "${projectRoot}" is not a directory.`);
    }

    const semanticSkills = await this.resolveSemanticSkills(input.moduleVersions);
    const desired = this.buildDesiredDirectories(adapter, semanticSkills);
    const previous = await this.readState(adapter, projectRoot);
    const previousPaths = new Set(previous?.directories.map((entry) => entry.path) ?? []);
    const desiredPaths = new Set<string>();

    for (const entry of desired) {
      this.assertManagedPath(adapter, entry.path);
      if (desiredPaths.has(entry.path)) {
        throw new EngineError(
          'HOST_CONFLICT',
          `Multiple integration entries target "${entry.path}".`,
          'Rename the semantic skill module so its host skill name does not collide.',
        );
      }
      desiredPaths.add(entry.path);

      const target = resolveManagedPath(projectRoot, entry.path);
      if (!previousPaths.has(entry.path) && (await pathExists(target))) {
        throw new EngineError(
          'HOST_CONFLICT',
          `Path "${entry.path}" already exists and is not managed by the ${adapter.name} integration.`,
          'Move the existing path away, or remove the conflicting host files first.',
        );
      }
    }

    for (const entry of previous?.directories ?? []) {
      if (!desiredPaths.has(entry.path)) {
        await rm(resolveManagedPath(projectRoot, entry.path), { recursive: true, force: true });
      }
    }

    for (const entry of desired) {
      const target = resolveManagedPath(projectRoot, entry.path);
      if (previousPaths.has(entry.path)) {
        await rm(target, { recursive: true, force: true });
      }
      await this.writeDirectory(target, entry);
    }

    const state: HostState = {
      schemaVersion: 1,
      host: adapter.id,
      directories: desired.map((entry): HostStateDirectory => {
        if (entry.kind === 'commands') {
          return { kind: 'commands', path: entry.path };
        }
        if (entry.kind === 'builtin-skill') {
          return { kind: 'builtin-skill', path: entry.path };
        }
        return {
          kind: 'semantic-skill',
          path: entry.path,
          moduleId: entry.moduleId,
          moduleVersion: entry.moduleVersion,
        };
      }),
    };
    const stateFile = resolve(projectRoot, hostStatePath(adapter.id));
    await mkdir(dirname(stateFile), { recursive: true });
    await writeFile(stateFile, stringifyYaml(state), 'utf8');
    return state;
  }

  async status(hostId: string, projectPath: string): Promise<HostState | null> {
    const adapter = this.getHost(hostId);
    return this.readState(adapter, resolve(projectPath));
  }

  async listInstalled(projectPath: string): Promise<HostState[]> {
    const projectRoot = resolve(projectPath);
    const states: HostState[] = [];
    for (const adapter of this.adapters.values()) {
      const state = await this.readState(adapter, projectRoot);
      if (state) {
        states.push(state);
      }
    }
    return states;
  }

  async remove(hostId: string, projectPath: string): Promise<void> {
    const adapter = this.getHost(hostId);
    const projectRoot = resolve(projectPath);
    const state = await this.readState(adapter, projectRoot);
    if (!state) {
      throw new EngineError(
        'HOST_NOT_INSTALLED',
        `Host integration "${adapter.id}" is not installed in this project.`,
        `Install it with \`umbraloom host install ${adapter.id}\`.`,
      );
    }

    for (const entry of state.directories) {
      await rm(resolveManagedPath(projectRoot, entry.path), { recursive: true, force: true });
    }
    await rm(resolve(projectRoot, hostStatePath(adapter.id)), { force: true });
  }

  private buildDesiredDirectories(
    adapter: HostAdapter,
    semanticSkills: readonly SemanticSkillSource[],
  ): DesiredDirectory[] {
    const desired: DesiredDirectory[] = adapter.renderCommands(HOST_COMMANDS).map((artifact) => ({
      kind: 'commands',
      path: artifact.path,
      files: artifact.files,
    }));

    for (const artifact of adapter.renderSkills(HOST_SKILLS)) {
      desired.push({
        kind: 'builtin-skill',
        path: artifact.path,
        files: artifact.files,
      });
    }

    for (const skill of semanticSkills) {
      desired.push({
        kind: 'semantic-skill',
        path: adapter.semanticSkillDirectory(skill.moduleId),
        packagePath: skill.packagePath,
        moduleId: skill.moduleId,
        moduleVersion: skill.moduleVersion,
      });
    }

    return desired;
  }

  private async resolveSemanticSkills(
    moduleVersions?: Readonly<Record<string, string>>,
  ): Promise<SemanticSkillSource[]> {
    const statuses = await this.options.moduleStore.list();
    const skills: SemanticSkillSource[] = [];

    for (const status of statuses) {
      if (!status.enabled) {
        continue;
      }
      const version = moduleVersions?.[status.id] ?? status.activeVersion;
      if (version === null) {
        continue;
      }
      const manifest = await this.options.moduleStore.get(status.id, version);
      if (manifest.type !== 'semantic-skill') {
        continue;
      }
      const packagePath = await this.options.moduleStore.getPackagePath(
        status.id,
        manifest.version,
      );
      await this.validateSemanticSkillPackage(manifest.id, packagePath);
      skills.push({
        moduleId: manifest.id,
        moduleVersion: manifest.version,
        packagePath,
      });
    }

    return skills;
  }

  private async validateSemanticSkillPackage(moduleId: string, packagePath: string): Promise<void> {
    const skillPath = join(packagePath, SEMANTIC_SKILL_FILE);
    const content = await readFile(skillPath, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        throw new EngineError(
          'SEMANTIC_SKILL_INVALID',
          `Semantic skill module "${moduleId}" has no ${SEMANTIC_SKILL_FILE}.`,
        );
      }
      throw error;
    });
    const document = parseSemanticSkillDocument(content, skillPath);
    assertSemanticSkillName(document, moduleId, skillPath);
  }

  private async writeDirectory(target: string, entry: DesiredDirectory): Promise<void> {
    if (entry.kind === 'semantic-skill') {
      await mkdir(dirname(target), { recursive: true });
      await cp(entry.packagePath, target, { recursive: true });
      return;
    }

    await mkdir(target, { recursive: true });
    for (const [relativePath, content] of Object.entries(entry.files)) {
      const filePath = resolve(target, relativePath);
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, content, 'utf8');
    }
  }

  private async readState(adapter: HostAdapter, projectRoot: string): Promise<HostState | null> {
    const stateFile = resolve(projectRoot, hostStatePath(adapter.id));
    let content: string;
    try {
      content = await readFile(stateFile, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }

    const state = parseYamlWithSchema(
      content,
      hostStateSchema,
      `Host integration state at ${stateFile}`,
      'HOST_STATE_INVALID',
    );
    if (state.host !== adapter.id) {
      throw new EngineError(
        'HOST_STATE_INVALID',
        `Host integration state at ${stateFile} belongs to "${state.host}", not "${adapter.id}".`,
      );
    }

    const seen = new Set<string>();
    for (const entry of state.directories) {
      if (seen.has(entry.path)) {
        throw new EngineError(
          'HOST_STATE_INVALID',
          `Host integration state at ${stateFile} contains duplicate path "${entry.path}".`,
        );
      }
      seen.add(entry.path);
      this.assertManagedPath(adapter, entry.path);
      if (
        entry.kind === 'semantic-skill' &&
        entry.path !== adapter.semanticSkillDirectory(entry.moduleId)
      ) {
        throw new EngineError(
          'HOST_STATE_INVALID',
          `Host integration state at ${stateFile} maps module "${entry.moduleId}" to an unexpected path "${entry.path}".`,
        );
      }
      resolveManagedPath(projectRoot, entry.path);
    }

    return state;
  }

  private assertManagedPath(adapter: HostAdapter, relativePath: string): void {
    if (
      !isSafeRelativePath(relativePath) ||
      !relativePath.startsWith(`${adapter.rootDirectory}/`)
    ) {
      throw new EngineError(
        'HOST_STATE_INVALID',
        `Host integration path "${relativePath}" is outside the ${adapter.name} host directory.`,
      );
    }
  }
}

function isSafeRelativePath(value: string): boolean {
  if (value.length === 0 || value.includes('\\')) {
    return false;
  }
  if (value.startsWith('/')) {
    return false;
  }
  const normalized = posix.normalize(value);
  return normalized === value && normalized !== '.' && !normalized.startsWith('../');
}

function resolveManagedPath(projectRoot: string, relativePath: string): string {
  const root = resolve(projectRoot);
  const target = resolve(root, relativePath);
  if (!target.startsWith(`${root}${sep}`)) {
    throw new EngineError(
      'HOST_STATE_INVALID',
      `Host integration path "${relativePath}" resolves outside the project.`,
    );
  }
  return target;
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}
