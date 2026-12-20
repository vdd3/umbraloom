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
import type { HostAdapter, HostAdapterSummary } from './host-adapter';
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

export interface InstallHostInput {
  host: string;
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
    const desired = this.buildDesiredDirectories(adapter);
    const previous = await this.readState(adapter);
    const previousPaths = new Set(previous?.directories.map((entry) => entry.path) ?? []);
    const desiredPaths = new Set<string>();

    for (const entry of desired) {
      this.assertManagedPath(adapter, entry.path);
      if (desiredPaths.has(entry.path)) {
        throw new EngineError(
          'HOST_CONFLICT',
          `Multiple integration entries target "${entry.path}".`,
        );
      }
      desiredPaths.add(entry.path);

      const target = resolveManagedPath(this.userHome, entry.path);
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
        await rm(resolveManagedPath(this.userHome, entry.path), { recursive: true, force: true });
      }
    }

    for (const entry of desired) {
      const target = resolveManagedPath(this.userHome, entry.path);
      if (previousPaths.has(entry.path)) {
        await rm(target, { recursive: true, force: true });
      }
      await this.writeDirectory(target, entry);
    }

    const state: HostState = {
      schemaVersion: 1,
      host: adapter.id,
      directories: desired.map((entry): HostStateDirectory => ({
        kind: entry.kind,
        path: entry.path,
      })),
    };
    const stateFile = resolve(this.stateRoot, hostStatePath(adapter.id));
    await mkdir(dirname(stateFile), { recursive: true });
    await writeFile(stateFile, stringifyYaml(state), 'utf8');
    return state;
  }

  async status(hostId: string): Promise<HostState | null> {
    return this.readState(this.getHost(hostId));
  }

  async listInstalled(): Promise<HostState[]> {
    const states: HostState[] = [];
    for (const adapter of this.adapters.values()) {
      const state = await this.readState(adapter);
      if (state) {
        states.push(state);
      }
    }
    return states;
  }

  async remove(hostId: string): Promise<void> {
    const adapter = this.getHost(hostId);
    const state = await this.readState(adapter);
    if (!state) {
      throw new EngineError(
        'HOST_NOT_INSTALLED',
        `Host integration "${adapter.id}" is not installed.`,
        `Install it with \`umbraloom host install ${adapter.id}\`.`,
      );
    }

    for (const entry of state.directories) {
      await rm(resolveManagedPath(this.userHome, entry.path), { recursive: true, force: true });
    }
    await rm(resolve(this.stateRoot, hostStatePath(adapter.id)), { force: true });
  }

  private buildDesiredDirectories(adapter: HostAdapter): DesiredDirectory[] {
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

    return desired;
  }

  private async writeDirectory(target: string, entry: DesiredDirectory): Promise<void> {
    await mkdir(target, { recursive: true });
    for (const [relativePath, content] of Object.entries(entry.files)) {
      const filePath = resolve(target, relativePath);
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, content, 'utf8');
    }
  }

  private async readState(adapter: HostAdapter): Promise<HostState | null> {
    const stateFile = resolve(this.stateRoot, hostStatePath(adapter.id));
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
      resolveManagedPath(this.userHome, entry.path);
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
