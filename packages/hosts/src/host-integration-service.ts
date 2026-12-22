/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, posix, resolve, sep } from 'node:path';
import { EngineError, parseYamlWithSchema, stringifyYaml } from '@umbraloom/engine';
import { ClaudeCodeHostAdapter } from './claude-code';
import { CodexHostAdapter } from './codex';
import { DeepSeekHarnessHostAdapter } from './deepseek-harness';
import { FactoryDroidHostAdapter } from './factory-droid';
import { GeminiCliHostAdapter } from './gemini-cli';
import { GitHubCopilotCliHostAdapter } from './github-copilot-cli';
import { HOST_COMMANDS } from './commands';
import { JetBrainsJunieHostAdapter } from './junie';
import { KiroHostAdapter } from './kiro';
import { OpenCodeHostAdapter } from './opencode';
import { QoderHostAdapter } from './qoder';
import { CursorHostAdapter } from './cursor';
import { WindsurfHostAdapter } from './windsurf';
import type { HostAdapter, HostAdapterSummary, HostScope } from './host-adapter';
import { HOST_SKILLS } from './skills';
import {
  hostStatePath,
  hostStateSchema,
  type HostState,
  type HostStateDirectory,
} from './host-state';

export interface HostIntegrationServiceOptions {
  adapters?: readonly HostAdapter[] | undefined;
  userHome: string;
  stateRoot: string;
}

export interface HostScopeOptions {
  scope?: HostScope | undefined;
  projectPath?: string | undefined;
}

export interface InstallHostInput extends HostScopeOptions {
  host: string;
}

interface HostInstallTarget {
  scope: HostScope;
  baseRoot: string;
  stateRoot: string;
  rootDirectory: string;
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
    };

export class HostIntegrationService {
  private readonly adapters: Map<string, HostAdapter>;
  private readonly userHome: string;
  private readonly stateRoot: string;

  constructor(private readonly options: HostIntegrationServiceOptions) {
    this.adapters = new Map();
    this.userHome = resolve(options.userHome);
    this.stateRoot = resolve(options.stateRoot);
    for (const adapter of options.adapters ?? [
      new ClaudeCodeHostAdapter(),
      new CodexHostAdapter(),
      new QoderHostAdapter(),
      new DeepSeekHarnessHostAdapter(),
      new CursorHostAdapter(),
      new GitHubCopilotCliHostAdapter(),
      new GeminiCliHostAdapter(),
      new WindsurfHostAdapter(),
      new OpenCodeHostAdapter(),
      new KiroHostAdapter(),
      new JetBrainsJunieHostAdapter(),
      new FactoryDroidHostAdapter(),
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
    const target = this.resolveInstallTarget(adapter, input);
    const desired = this.buildDesiredDirectories(adapter, target.scope);
    const previous = await this.readState(adapter, target);
    const previousPaths = new Set(previous?.directories.map((entry) => entry.path) ?? []);
    const desiredPaths = new Set<string>();

    for (const entry of desired) {
      this.assertManagedPath(adapter, entry.path, target.rootDirectory);
      if (desiredPaths.has(entry.path)) {
        throw new EngineError(
          'HOST_CONFLICT',
          `Multiple integration entries target "${entry.path}".`,
        );
      }
      desiredPaths.add(entry.path);

      const managedPath = resolveManagedPath(target.baseRoot, entry.path);
      if (!previousPaths.has(entry.path) && (await pathExists(managedPath))) {
        throw new EngineError(
          'HOST_CONFLICT',
          `Path "${entry.path}" already exists and is not managed by the ${adapter.name} integration.`,
          'Move the existing path away, or remove the conflicting host files first.',
        );
      }
    }

    for (const entry of previous?.directories ?? []) {
      if (!desiredPaths.has(entry.path)) {
        await rm(resolveManagedPath(target.baseRoot, entry.path), {
          recursive: true,
          force: true,
        });
      }
    }

    for (const entry of desired) {
      const managedPath = resolveManagedPath(target.baseRoot, entry.path);
      if (previousPaths.has(entry.path)) {
        await rm(managedPath, { recursive: true, force: true });
      }
      await this.writeDirectory(managedPath, entry);
    }

    const state: HostState = {
      schemaVersion: 1,
      host: adapter.id,
      directories: desired.map((entry): HostStateDirectory => ({
        kind: entry.kind,
        path: entry.path,
      })),
    };
    const stateFile = resolve(target.stateRoot, hostStatePath(adapter.id));
    await mkdir(dirname(stateFile), { recursive: true });
    await writeFile(stateFile, stringifyYaml(state), 'utf8');
    return state;
  }

  async status(hostId: string, options: HostScopeOptions = {}): Promise<HostState | null> {
    const adapter = this.getHost(hostId);
    return this.readState(adapter, this.resolveInstallTarget(adapter, options));
  }

  async listInstalled(options: HostScopeOptions = {}): Promise<HostState[]> {
    const states: HostState[] = [];
    for (const adapter of this.adapters.values()) {
      const state = await this.readState(adapter, this.resolveInstallTarget(adapter, options));
      if (state) {
        states.push(state);
      }
    }
    return states;
  }

  async remove(hostId: string, options: HostScopeOptions = {}): Promise<void> {
    const adapter = this.getHost(hostId);
    const target = this.resolveInstallTarget(adapter, options);
    const state = await this.readState(adapter, target);
    if (!state) {
      throw new EngineError(
        'HOST_NOT_INSTALLED',
        `Host integration "${adapter.id}" is not installed.`,
        `Install it with \`umbraloom host install ${adapter.id}\`.`,
      );
    }

    for (const entry of state.directories) {
      await rm(resolveManagedPath(target.baseRoot, entry.path), { recursive: true, force: true });
    }
    await rm(resolve(target.stateRoot, hostStatePath(adapter.id)), { force: true });
  }

  private buildDesiredDirectories(adapter: HostAdapter, scope: HostScope): DesiredDirectory[] {
    const renderCommands =
      scope === 'project'
        ? (adapter.renderProjectCommands?.bind(adapter) ?? adapter.renderCommands.bind(adapter))
        : adapter.renderCommands.bind(adapter);
    const renderSkills =
      scope === 'project'
        ? (adapter.renderProjectSkills?.bind(adapter) ?? adapter.renderSkills.bind(adapter))
        : adapter.renderSkills.bind(adapter);
    const desired: DesiredDirectory[] = renderCommands(HOST_COMMANDS).map((artifact) => ({
      kind: 'commands',
      path: artifact.path,
      files: artifact.files,
    }));

    for (const artifact of renderSkills(HOST_SKILLS)) {
      desired.push({
        kind: 'builtin-skill',
        path: artifact.path,
        files: artifact.files,
      });
    }

    return desired;
  }

  private resolveInstallTarget(adapter: HostAdapter, options: HostScopeOptions): HostInstallTarget {
    const scope = options.scope ?? 'global';
    if (scope === 'global') {
      return {
        scope,
        baseRoot: this.userHome,
        stateRoot: this.stateRoot,
        rootDirectory: adapter.rootDirectory,
      };
    }

    if (!options.projectPath) {
      throw new EngineError(
        'INVALID_INPUT',
        'Project path is required for project-level host integration.',
      );
    }

    return {
      scope,
      baseRoot: resolve(options.projectPath),
      stateRoot: resolve(options.projectPath, '.umbraloom', 'hosts'),
      rootDirectory: adapter.projectRootDirectory ?? adapter.rootDirectory,
    };
  }

  private async writeDirectory(target: string, entry: DesiredDirectory): Promise<void> {
    await mkdir(target, { recursive: true });
    for (const [relativePath, content] of Object.entries(entry.files)) {
      const filePath = resolve(target, relativePath);
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, content, 'utf8');
    }
  }

  private async readState(
    adapter: HostAdapter,
    target: HostInstallTarget,
  ): Promise<HostState | null> {
    const stateFile = resolve(target.stateRoot, hostStatePath(adapter.id));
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
      this.assertManagedPath(adapter, entry.path, target.rootDirectory);
      resolveManagedPath(target.baseRoot, entry.path);
    }

    return state;
  }

  private assertManagedPath(
    adapter: HostAdapter,
    relativePath: string,
    rootDirectory: string,
  ): void {
    if (!isSafeRelativePath(relativePath) || !relativePath.startsWith(`${rootDirectory}/`)) {
      throw new EngineError(
        'HOST_STATE_INVALID',
        `Host integration path "${relativePath}" is outside the ${adapter.name} host directory.`,
      );
    }
  }
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return false;
    }
    throw error;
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

function resolveManagedPath(rootPath: string, relativePath: string): string {
  const root = resolve(rootPath);
  const target = resolve(root, relativePath);
  if (!target.startsWith(`${root}${sep}`)) {
    throw new EngineError(
      'HOST_STATE_INVALID',
      `Host integration path "${relativePath}" resolves outside the host root.`,
    );
  }
  return target;
}
