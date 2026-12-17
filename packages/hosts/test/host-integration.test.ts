/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FolderLockManager,
  FolderModuleStore,
  parseSemanticSkillDocument,
  stringifyYaml,
} from '@umbraloom/engine';
import { createTempDirectory, type TempDirectory } from '@umbraloom/test-kit';
import { HOST_COMMANDS, HOST_SKILLS, HostIntegrationService } from '../src';

const directories: TempDirectory[] = [];

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

interface Fixture {
  temp: TempDirectory;
  projectPath: string;
  store: FolderModuleStore;
  service: HostIntegrationService;
}

async function createFixture(): Promise<Fixture> {
  const temp = await createTempDirectory();
  directories.push(temp);
  const projectPath = join(temp.path, 'project');
  await mkdir(projectPath);
  const locks = new FolderLockManager(join(temp.path, 'locks'), {
    timeoutMs: 1000,
    retryDelayMs: 10,
  });
  const store = new FolderModuleStore(join(temp.path, 'modules'), locks);
  return {
    temp,
    projectPath,
    store,
    service: new HostIntegrationService({ moduleStore: store }),
  };
}

async function createSemanticSkillSource(
  fixture: Fixture,
  input: { id: string; version: string; body: string },
): Promise<string> {
  const source = join(fixture.temp.path, 'sources', `${input.id}-${input.version}`);
  await mkdir(source, { recursive: true });
  await writeFile(
    join(source, 'module.yaml'),
    stringifyYaml({
      schemaVersion: 1,
      id: input.id,
      name: `${input.id} skill`,
      version: input.version,
      type: 'semantic-skill',
      description: `${input.id} semantic skill`,
      capabilities: [{ id: 'skill.example', description: 'Example semantic skill' }],
    }),
  );
  await writeFile(
    join(source, 'SKILL.md'),
    [
      '---',
      `name: ${input.id}`,
      `description: ${input.id} instructions`,
      '---',
      '',
      input.body,
      '',
    ].join('\n'),
  );
  return source;
}

describe('Host integration', () => {
  it('installs Claude Code commands and Codex skills', async () => {
    const fixture = await createFixture();

    expect(HOST_SKILLS.map((skill) => skill.name)).toEqual([
      'umbraloom-core-access',
      'umbraloom-delivery',
      'umbraloom-memory',
      'umbraloom-sync',
    ]);
    expect(fixture.service.listHosts().map((host) => host.id)).toEqual([
      'claude-code',
      'codex',
      'qoder',
      'deepseek-harness',
    ]);

    const claude = await fixture.service.install({
      host: 'claude-code',
      projectPath: fixture.projectPath,
    });
    const commandsDirectory = join(fixture.projectPath, '.claude', 'commands', 'umbraloom');
    const commandFiles = (await readdir(commandsDirectory)).sort();
    expect(commandFiles).toEqual(HOST_COMMANDS.map((command) => `${command.id}.md`).sort());

    const statusFile = await readFile(join(commandsDirectory, 'status.md'), 'utf8');
    expect(statusFile).toContain('description:');
    expect(statusFile).toContain('umbraloom status');
    expect(statusFile).toContain('umbraloom stage list');
    expect(statusFile).not.toContain('argument-hint');

    const proposeFile = await readFile(join(commandsDirectory, 'propose.md'), 'utf8');
    expect(proposeFile).toContain('argument-hint: "[request]"');
    expect(proposeFile).toContain('$ARGUMENTS');

    const reviseFile = await readFile(join(commandsDirectory, 'revise.md'), 'utf8');
    expect(reviseFile).toContain('umbraloom change revise');
    expect(reviseFile).toContain('argument-hint: "[feedback]"');

    const recallFile = await readFile(join(commandsDirectory, 'recall.md'), 'utf8');
    expect(recallFile).toContain('umbraloom recall');

    const stageFile = await readFile(join(commandsDirectory, 'stage.md'), 'utf8');
    expect(stageFile).toContain('umbraloom stage show');
    expect(stageFile).toContain('there is no active stage');
    expect(stageFile).not.toContain('umbraloom stage next');
    expect(stageFile).not.toContain('umbraloom stage reopen');
    expect(claude.directories).toEqual([
      { kind: 'commands', path: '.claude/commands/umbraloom' },
      ...HOST_SKILLS.map((skill) => ({
        kind: 'builtin-skill',
        path: `.claude/skills/${skill.name}`,
      })),
    ]);
    expect(
      await readFile(
        join(fixture.projectPath, '.claude', 'skills', 'umbraloom-core-access', 'SKILL.md'),
        'utf8',
      ),
    ).toContain('umbraloom core path');
    expect(
      await readFile(
        join(fixture.projectPath, '.claude', 'skills', 'umbraloom-sync', 'SKILL.md'),
        'utf8',
      ),
    ).toContain('umbraloom core sync --status');

    const codex = await fixture.service.install({
      host: 'codex',
      projectPath: fixture.projectPath,
    });
    const codexStatus = await readFile(
      join(fixture.projectPath, '.agents', 'skills', 'umbraloom-status', 'SKILL.md'),
      'utf8',
    );
    const codexSkill = parseSemanticSkillDocument(codexStatus, 'generated Codex command skill');
    expect(codexSkill.frontmatter).toMatchObject({ name: 'umbraloom-status' });
    expect(codex.directories).toHaveLength(HOST_COMMANDS.length + HOST_SKILLS.length);
    expect((await readdir(join(fixture.projectPath, '.agents', 'skills'))).sort()).toEqual(
      [
        ...HOST_COMMANDS.map((command) => `umbraloom-${command.id}`),
        ...HOST_SKILLS.map((skill) => skill.name),
      ].sort(),
    );

    expect(
      (await fixture.service.listInstalled(fixture.projectPath)).map((state) => state.host),
    ).toEqual(['claude-code', 'codex']);
    expect(await fixture.service.status('claude-code', fixture.projectPath)).toEqual(claude);
    expect(await fixture.service.status('codex', fixture.projectPath)).toEqual(codex);
  });

  it('installs Qoder commands and DeepSeek Harness skills', async () => {
    const fixture = await createFixture();
    const source = await createSemanticSkillSource(fixture, {
      id: 'order-skill',
      version: '0.1.0',
      body: 'Order skill instructions.',
    });
    await fixture.store.install(source);

    const qoder = await fixture.service.install({
      host: 'qoder',
      projectPath: fixture.projectPath,
    });
    const qoderCommand = await readFile(
      join(fixture.projectPath, '.qoder', 'commands', 'umbraloom', 'propose.md'),
      'utf8',
    );
    expect(qoderCommand).toContain('name: "umbraloom-propose"');
    expect(qoderCommand).toContain('description:');
    expect(qoderCommand).not.toContain('argument-hint');
    expect(qoderCommand).not.toContain('$ARGUMENTS');
    expect(
      await readFile(
        join(fixture.projectPath, '.qoder', 'skills', 'order-skill', 'SKILL.md'),
        'utf8',
      ),
    ).toContain('Order skill instructions.');
    expect(qoder.directories).toEqual([
      { kind: 'commands', path: '.qoder/commands/umbraloom' },
      ...HOST_SKILLS.map((skill) => ({
        kind: 'builtin-skill',
        path: `.qoder/skills/${skill.name}`,
      })),
      {
        kind: 'semantic-skill',
        path: '.qoder/skills/order-skill',
        moduleId: 'order-skill',
        moduleVersion: '0.1.0',
      },
    ]);

    const deepseek = await fixture.service.install({
      host: 'deepseek-harness',
      projectPath: fixture.projectPath,
    });
    const deepseekCommand = await readFile(
      join(fixture.projectPath, '.dsh', 'skills', 'umbraloom-status', 'SKILL.md'),
      'utf8',
    );
    expect(
      parseSemanticSkillDocument(deepseekCommand, 'DeepSeek Harness command').frontmatter,
    ).toMatchObject({
      name: 'umbraloom-status',
    });
    expect(deepseekCommand).toContain('disable-model-invocation: true');
    expect(deepseekCommand).toContain('user-invocable: true');
    expect(deepseek.directories).toHaveLength(HOST_COMMANDS.length + HOST_SKILLS.length + 1);
    expect(deepseek.directories).toContainEqual({
      kind: 'semantic-skill',
      path: '.dsh/skills/order-skill',
      moduleId: 'order-skill',
      moduleVersion: '0.1.0',
    });
    expect(
      await readFile(
        join(fixture.projectPath, '.dsh', 'skills', 'order-skill', 'SKILL.md'),
        'utf8',
      ),
    ).toContain('Order skill instructions.');
  });

  it('installs semantic skills using the selected delivery pins', async () => {
    const fixture = await createFixture();
    const v1 = await createSemanticSkillSource(fixture, {
      id: 'order-skill',
      version: '0.1.0',
      body: 'Version one instructions.',
    });
    const v2 = await createSemanticSkillSource(fixture, {
      id: 'order-skill',
      version: '0.2.0',
      body: 'Version two instructions.',
    });
    await fixture.store.install(v1);
    await fixture.store.install(v2);

    let state = await fixture.service.install({
      host: 'claude-code',
      projectPath: fixture.projectPath,
      moduleVersions: { 'order-skill': '0.2.0' },
    });
    let skillFile = await readFile(
      join(fixture.projectPath, '.claude', 'skills', 'order-skill', 'SKILL.md'),
      'utf8',
    );
    expect(skillFile).toContain('Version two instructions.');
    expect(state.directories).toContainEqual({
      kind: 'semantic-skill',
      path: '.claude/skills/order-skill',
      moduleId: 'order-skill',
      moduleVersion: '0.2.0',
    });

    state = await fixture.service.install({
      host: 'claude-code',
      projectPath: fixture.projectPath,
    });
    skillFile = await readFile(
      join(fixture.projectPath, '.claude', 'skills', 'order-skill', 'SKILL.md'),
      'utf8',
    );
    expect(skillFile).toContain('Version one instructions.');
    expect(state.directories).toContainEqual({
      kind: 'semantic-skill',
      path: '.claude/skills/order-skill',
      moduleId: 'order-skill',
      moduleVersion: '0.1.0',
    });

    await fixture.store.disable('order-skill');
    state = await fixture.service.install({
      host: 'claude-code',
      projectPath: fixture.projectPath,
    });
    expect(state.directories.some((entry) => entry.kind === 'semantic-skill')).toBe(false);
    await expect(
      readFile(join(fixture.projectPath, '.claude', 'skills', 'order-skill', 'SKILL.md'), 'utf8'),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('refuses to overwrite unmanaged host files and removes managed files cleanly', async () => {
    const fixture = await createFixture();
    const commandDirectory = join(fixture.projectPath, '.claude', 'commands', 'umbraloom');
    await mkdir(commandDirectory, { recursive: true });
    await writeFile(join(commandDirectory, 'status.md'), 'existing file', 'utf8');

    await expect(
      fixture.service.install({ host: 'claude-code', projectPath: fixture.projectPath }),
    ).rejects.toMatchObject({ code: 'HOST_CONFLICT' });

    await rm(commandDirectory, { recursive: true, force: true });
    const source = await createSemanticSkillSource(fixture, {
      id: 'order-skill',
      version: '0.1.0',
      body: 'Order skill instructions.',
    });
    await fixture.store.install(source);
    const state = await fixture.service.install({
      host: 'claude-code',
      projectPath: fixture.projectPath,
    });
    expect(state.directories.some((entry) => entry.kind === 'semantic-skill')).toBe(true);

    await fixture.service.remove('claude-code', fixture.projectPath);
    await expect(readdir(commandDirectory)).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(
      readdir(join(fixture.projectPath, '.claude', 'skills', 'order-skill')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await fixture.service.status('claude-code', fixture.projectPath)).toBeNull();
    await expect(fixture.service.remove('claude-code', fixture.projectPath)).rejects.toMatchObject({
      code: 'HOST_NOT_INSTALLED',
    });
  });

  it('reports conflicting command and semantic skill paths', async () => {
    const fixture = await createFixture();
    const source = await createSemanticSkillSource(fixture, {
      id: 'umbraloom-status',
      version: '0.1.0',
      body: 'Collides with the generated command skill.',
    });
    await fixture.store.install(source);

    await expect(
      fixture.service.install({ host: 'codex', projectPath: fixture.projectPath }),
    ).rejects.toMatchObject({ code: 'HOST_CONFLICT' });
  });

  it('rejects pinned semantic skill versions that are not installed', async () => {
    const fixture = await createFixture();
    const source = await createSemanticSkillSource(fixture, {
      id: 'order-skill',
      version: '0.1.0',
      body: 'Order skill instructions.',
    });
    await fixture.store.install(source);

    await expect(
      fixture.service.install({
        host: 'claude-code',
        projectPath: fixture.projectPath,
        moduleVersions: { 'order-skill': '9.9.9' },
      }),
    ).rejects.toMatchObject({ code: 'MODULE_VERSION_NOT_FOUND' });
  });
});
