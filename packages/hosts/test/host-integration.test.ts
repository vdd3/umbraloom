/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseSkillDocument } from '@umbraloom/engine';
import { createTempDirectory, type TempDirectory } from '@umbraloom/test-kit';
import { HOST_COMMANDS, HOST_SKILLS, HostIntegrationService } from '../src';

const directories: TempDirectory[] = [];

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

interface Fixture {
  temp: TempDirectory;
  userHome: string;
  stateRoot: string;
  service: HostIntegrationService;
}

async function createFixture(): Promise<Fixture> {
  const temp = await createTempDirectory();
  directories.push(temp);
  const userHome = join(temp.path, 'home');
  const stateRoot = join(temp.path, 'state');
  await mkdir(userHome);
  return {
    temp,
    userHome,
    stateRoot,
    service: new HostIntegrationService({ userHome, stateRoot }),
  };
}

describe('Host integration', () => {
  it('installs Claude Code commands and Codex skills globally', async () => {
    const fixture = await createFixture();

    expect(HOST_SKILLS.map((skill) => skill.name)).toEqual([
      'umbraloom-core-access',
      'umbraloom-delivery',
      'umbraloom-guide',
      'umbraloom-memory',
      'umbraloom-preflight',
      'umbraloom-sync',
    ]);
    expect(fixture.service.listHosts().map((host) => host.id)).toEqual([
      'claude-code',
      'codex',
      'qoder',
      'deepseek-harness',
      'cursor',
      'copilot-cli',
      'gemini-cli',
      'windsurf',
      'opencode',
      'kiro',
      'junie',
      'factory-droid',
    ]);

    const claude = await fixture.service.install({ host: 'claude-code' });
    const commandsDirectory = join(fixture.userHome, '.claude', 'commands', 'umbraloom');
    const commandFiles = (await readdir(commandsDirectory)).sort();
    expect(commandFiles).toEqual(HOST_COMMANDS.map((command) => `${command.id}.md`).sort());

    const statusFile = await readFile(join(commandsDirectory, 'status.md'), 'utf8');
    expect(statusFile).toContain('description:');
    expect(statusFile).toContain('umbraloom status');
    expect(statusFile).toContain('umbraloom stage list');
    expect(statusFile).not.toContain('argument-hint');

    const setupFile = await readFile(join(commandsDirectory, 'setup.md'), 'utf8');
    expect(setupFile).toContain('umbraloom init');
    expect(setupFile).toContain('umbraloom project add');
    expect(setupFile).toContain('umbraloom business show');
    expect(setupFile).toContain('umbraloom delivery use');

    const archiveFile = await readFile(join(commandsDirectory, 'archive.md'), 'utf8');
    expect(archiveFile).toContain('umbraloom business show');
    expect(archiveFile).toContain('umbraloom business apply');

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
        join(fixture.userHome, '.claude', 'skills', 'umbraloom-core-access', 'SKILL.md'),
        'utf8',
      ),
    ).toContain('umbraloom core path');
    const preflightSkill = await readFile(
      join(fixture.userHome, '.claude', 'skills', 'umbraloom-preflight', 'SKILL.md'),
      'utf8',
    );
    expect(preflightSkill).toContain('umbraloom status');
    expect(preflightSkill).toContain('umbraloom business show');
    expect(
      await readFile(
        join(fixture.userHome, '.claude', 'skills', 'umbraloom-sync', 'SKILL.md'),
        'utf8',
      ),
    ).toContain('umbraloom core sync --status');

    const codex = await fixture.service.install({ host: 'codex' });
    const codexStatus = await readFile(
      join(fixture.userHome, '.agents', 'skills', 'umbraloom-status', 'SKILL.md'),
      'utf8',
    );
    const codexSkill = parseSkillDocument(codexStatus, 'generated Codex command skill');
    expect(codexSkill.frontmatter).toMatchObject({ name: 'umbraloom-status' });
    expect(codex.directories).toHaveLength(HOST_COMMANDS.length + HOST_SKILLS.length);
    expect((await readdir(join(fixture.userHome, '.agents', 'skills'))).sort()).toEqual(
      [
        ...HOST_COMMANDS.map((command) => `umbraloom-${command.id}`),
        ...HOST_SKILLS.map((skill) => skill.name),
      ].sort(),
    );

    expect((await fixture.service.listInstalled()).map((state) => state.host)).toEqual([
      'claude-code',
      'codex',
    ]);
    expect(await fixture.service.status('claude-code')).toEqual(claude);
    expect(await fixture.service.status('codex')).toEqual(codex);
  });

  it('installs Qoder commands and DeepSeek Harness skills globally', async () => {
    const fixture = await createFixture();

    const qoder = await fixture.service.install({ host: 'qoder' });
    const qoderCommand = await readFile(
      join(fixture.userHome, '.qoder', 'commands', 'umbraloom', 'propose.md'),
      'utf8',
    );
    expect(qoderCommand).toContain('name: "umbraloom-propose"');
    expect(qoderCommand).toContain('description:');
    expect(qoderCommand).not.toContain('argument-hint');
    expect(qoderCommand).not.toContain('$ARGUMENTS');
    expect(qoder.directories).toEqual([
      { kind: 'commands', path: '.qoder/commands/umbraloom' },
      ...HOST_SKILLS.map((skill) => ({
        kind: 'builtin-skill',
        path: `.qoder/skills/${skill.name}`,
      })),
    ]);

    const deepseek = await fixture.service.install({ host: 'deepseek-harness' });
    const deepseekCommand = await readFile(
      join(fixture.userHome, '.dsh', 'skills', 'umbraloom-status', 'SKILL.md'),
      'utf8',
    );
    expect(
      parseSkillDocument(deepseekCommand, 'DeepSeek Harness command').frontmatter,
    ).toMatchObject({
      name: 'umbraloom-status',
    });
    expect(deepseekCommand).toContain('disable-model-invocation: true');
    expect(deepseekCommand).toContain('user-invocable: true');
    expect(deepseek.directories).toHaveLength(HOST_COMMANDS.length + HOST_SKILLS.length);
  });

  it('installs the first-batch direct-use agents as skill-based integrations', async () => {
    const fixture = await createFixture();
    const hosts = [
      { id: 'cursor', skillsDirectory: '.cursor/skills' },
      { id: 'copilot-cli', skillsDirectory: '.copilot/skills' },
      { id: 'gemini-cli', skillsDirectory: '.gemini/skills' },
      { id: 'windsurf', skillsDirectory: '.codeium/windsurf/skills' },
      { id: 'opencode', skillsDirectory: '.config/opencode/skills' },
      { id: 'kiro', skillsDirectory: '.kiro/skills' },
      { id: 'junie', skillsDirectory: '.junie/skills' },
      { id: 'factory-droid', skillsDirectory: '.factory/skills' },
    ];

    for (const host of hosts) {
      const state = await fixture.service.install({ host: host.id });
      expect(state.host).toBe(host.id);
      expect(state.directories).toHaveLength(HOST_COMMANDS.length + HOST_SKILLS.length);
      expect(state.directories.every((entry) => entry.path.startsWith(host.skillsDirectory))).toBe(
        true,
      );

      const guide = await readFile(
        join(fixture.userHome, host.skillsDirectory, 'umbraloom-guide', 'SKILL.md'),
        'utf8',
      );
      expect(parseSkillDocument(guide, `${host.id} guide`).frontmatter).toMatchObject({
        name: 'umbraloom-guide',
      });
      expect(guide).toContain('umbraloom status');
      expect(guide).toContain('umbraloom business show');
      expect(guide).toContain('umbraloom delivery use');

      const setup = await readFile(
        join(fixture.userHome, host.skillsDirectory, 'umbraloom-setup', 'SKILL.md'),
        'utf8',
      );
      expect(parseSkillDocument(setup, `${host.id} setup`).frontmatter).toMatchObject({
        name: 'umbraloom-setup',
      });
      expect(setup).toContain('umbraloom project add');
    }

    expect((await fixture.service.listInstalled()).map((state) => state.host)).toEqual(
      hosts.map((host) => host.id),
    );
  });

  it('refuses to overwrite unmanaged host files and removes managed files cleanly', async () => {
    const fixture = await createFixture();
    const commandDirectory = join(fixture.userHome, '.claude', 'commands', 'umbraloom');
    await mkdir(commandDirectory, { recursive: true });
    await writeFile(join(commandDirectory, 'status.md'), 'existing file', 'utf8');

    await expect(fixture.service.install({ host: 'claude-code' })).rejects.toMatchObject({
      code: 'HOST_CONFLICT',
    });

    await rm(commandDirectory, { recursive: true, force: true });
    const state = await fixture.service.install({ host: 'claude-code' });
    expect(state.directories.some((entry) => entry.kind === 'builtin-skill')).toBe(true);

    await fixture.service.remove('claude-code');
    await expect(readdir(commandDirectory)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await fixture.service.status('claude-code')).toBeNull();
    await expect(fixture.service.remove('claude-code')).rejects.toMatchObject({
      code: 'HOST_NOT_INSTALLED',
    });
  });
});
