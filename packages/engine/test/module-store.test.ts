/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createTempDirectory, type TempDirectory } from '@umbraloom/test-kit';
import {
  FolderLockManager,
  FolderModuleStore,
  type ModuleCapability,
  type ModuleType,
} from '../src';
import { stringifyYaml } from '../src/yaml';

const directories: TempDirectory[] = [];

afterEach(async () => {
  await Promise.all(directories.map((directory) => directory.cleanup()));
  directories.length = 0;
});

interface Fixture {
  temp: TempDirectory;
  root: string;
  store: FolderModuleStore;
}

async function createFixture(): Promise<Fixture> {
  const temp = await createTempDirectory();
  directories.push(temp);
  const root = join(temp.path, 'modules');
  const locks = new FolderLockManager(join(temp.path, 'locks'), {
    timeoutMs: 1000,
    retryDelayMs: 10,
  });
  return { temp, root, store: new FolderModuleStore(root, locks) };
}

async function createSource(
  fixture: Fixture,
  input: {
    id: string;
    version: string;
    type?: ModuleType;
    capabilities?: ModuleCapability[];
    content?: string;
    skillName?: string;
    skipSkillFile?: boolean;
  },
): Promise<string> {
  const source = join(fixture.temp.path, 'sources', `${input.id}-${input.version}`);
  const type = input.type ?? 'semantic-skill';
  await mkdir(join(source, 'assets'), { recursive: true });
  await writeFile(
    join(source, 'module.yaml'),
    stringifyYaml({
      schemaVersion: 1,
      id: input.id,
      name: `${input.id} module`,
      version: input.version,
      type,
      description: `Module ${input.version}`,
      capabilities: input.capabilities ?? [
        { id: 'skill.example', description: 'Example capability' },
      ],
    }),
  );
  await writeFile(
    join(source, 'assets', 'content.md'),
    input.content ?? `content ${input.version}`,
  );
  if (type === 'semantic-skill' && input.skipSkillFile !== true) {
    await writeFile(
      join(source, 'SKILL.md'),
      [
        '---',
        `name: ${input.skillName ?? input.id}`,
        `description: ${input.id} instructions`,
        '---',
        '',
        `Follow the ${input.id} instructions.`,
        '',
      ].join('\n'),
    );
  }
  return source;
}

describe('FolderModuleStore', () => {
  it('installs a module copy and makes its first version active', async () => {
    const fixture = await createFixture();
    const source = await createSource(fixture, {
      id: 'order-skill',
      version: '0.1.0',
      capabilities: [{ id: 'skill.order', description: 'Handle order workflows' }],
    });

    const installed = await fixture.store.install(source);
    expect(installed).toMatchObject({
      id: 'order-skill',
      version: '0.1.0',
      type: 'semantic-skill',
    });

    const modules = await fixture.store.list();
    expect(modules).toHaveLength(1);
    expect(modules[0]).toMatchObject({
      id: 'order-skill',
      enabled: true,
      activeVersion: '0.1.0',
    });
    expect(modules[0]?.versions).toHaveLength(1);
    expect(
      await readFile(join(fixture.root, 'order-skill', '0.1.0', 'assets', 'content.md'), 'utf8'),
    ).toBe('content 0.1.0');

    const capabilities = await fixture.store.capabilities();
    expect(capabilities).toEqual([
      {
        id: 'skill.order',
        description: 'Handle order workflows',
        moduleId: 'order-skill',
        moduleVersion: '0.1.0',
        moduleType: 'semantic-skill',
      },
    ]);
  });

  it('keeps the active version when another version is installed, then switches and disables', async () => {
    const fixture = await createFixture();
    const v1 = await createSource(fixture, {
      id: 'order-skill',
      version: '0.1.0',
      capabilities: [{ id: 'skill.v1', description: 'Version one' }],
    });
    const v2 = await createSource(fixture, {
      id: 'order-skill',
      version: '0.2.0',
      capabilities: [{ id: 'skill.v2', description: 'Version two' }],
    });

    await fixture.store.install(v1);
    await fixture.store.install(v2);

    const status = (await fixture.store.list())[0]!;
    expect(status.activeVersion).toBe('0.1.0');
    expect(status.versions.map((manifest) => manifest.version)).toEqual(['0.1.0', '0.2.0']);
    expect((await fixture.store.capabilities())[0]?.id).toBe('skill.v1');

    const switched = await fixture.store.enable('order-skill', '0.2.0');
    expect(switched).toMatchObject({ id: 'order-skill', enabled: true, activeVersion: '0.2.0' });
    expect((await fixture.store.capabilities())[0]?.id).toBe('skill.v2');

    const disabled = await fixture.store.disable('order-skill');
    expect(disabled.enabled).toBe(false);
    expect(disabled.activeVersion).toBe('0.2.0');
    expect(await fixture.store.capabilities()).toEqual([]);

    const reenabled = await fixture.store.enable('order-skill');
    expect(reenabled).toMatchObject({ enabled: true, activeVersion: '0.2.0' });
  });

  it('rejects duplicate versions, invalid manifests, and missing sources', async () => {
    const fixture = await createFixture();
    const source = await createSource(fixture, { id: 'order-skill', version: '0.1.0' });
    await fixture.store.install(source);

    await expect(fixture.store.install(source)).rejects.toMatchObject({
      code: 'MODULE_VERSION_CONFLICT',
    });

    const invalidSource = await createSource(fixture, {
      id: 'invalid-skill',
      version: '1.0',
    });
    await expect(fixture.store.install(invalidSource)).rejects.toMatchObject({
      code: 'MODULE_INVALID',
    });

    const duplicateCapabilities = await createSource(fixture, {
      id: 'duplicate-skill',
      version: '0.1.0',
      capabilities: [
        { id: 'skill.same', description: 'First' },
        { id: 'skill.same', description: 'Second' },
      ],
    });
    await expect(fixture.store.install(duplicateCapabilities)).rejects.toMatchObject({
      code: 'MODULE_INVALID',
    });

    await expect(
      fixture.store.install(join(fixture.temp.path, 'missing-source')),
    ).rejects.toMatchObject({ code: 'MODULE_SOURCE_INVALID' });
  });

  it('requires semantic-skill modules to provide a valid and matching SKILL.md', async () => {
    const fixture = await createFixture();
    const missing = await createSource(fixture, {
      id: 'missing-skill',
      version: '0.1.0',
      skipSkillFile: true,
    });
    await expect(fixture.store.install(missing)).rejects.toMatchObject({
      code: 'SEMANTIC_SKILL_INVALID',
    });

    const mismatch = await createSource(fixture, {
      id: 'mismatch-skill',
      version: '0.1.0',
      skillName: 'other-skill',
    });
    await expect(fixture.store.install(mismatch)).rejects.toMatchObject({
      code: 'SEMANTIC_SKILL_INVALID',
    });
  });

  it('returns installed package paths for host integration', async () => {
    const fixture = await createFixture();
    await fixture.store.install(
      await createSource(fixture, { id: 'order-skill', version: '0.1.0' }),
    );

    const expected = join(fixture.root, 'order-skill', '0.1.0');
    expect(await fixture.store.getPackagePath('order-skill')).toBe(expected);
    expect(await fixture.store.getPackagePath('order-skill', '0.1.0')).toBe(expected);
    await expect(fixture.store.getPackagePath('order-skill', '9.9.9')).rejects.toMatchObject({
      code: 'MODULE_VERSION_NOT_FOUND',
    });
  });

  it('removes versions and protects the active version while others remain', async () => {
    const fixture = await createFixture();
    const v1 = await createSource(fixture, { id: 'order-skill', version: '0.1.0' });
    const v2 = await createSource(fixture, { id: 'order-skill', version: '0.2.0' });
    await fixture.store.install(v1);
    await fixture.store.install(v2);

    await expect(fixture.store.remove('order-skill', '0.1.0')).rejects.toMatchObject({
      code: 'MODULE_VERSION_ACTIVE',
    });

    await fixture.store.remove('order-skill', '0.2.0');
    const status = (await fixture.store.list())[0]!;
    expect(status.activeVersion).toBe('0.1.0');
    expect(status.versions.map((manifest) => manifest.version)).toEqual(['0.1.0']);

    await fixture.store.remove('order-skill', '0.1.0');
    expect(await fixture.store.list()).toEqual([]);
    await expect(fixture.store.get('order-skill')).rejects.toMatchObject({
      code: 'MODULE_NOT_FOUND',
    });
  });

  it('removes a module and all versions when no version is specified', async () => {
    const fixture = await createFixture();
    await fixture.store.install(
      await createSource(fixture, { id: 'order-skill', version: '0.1.0' }),
    );
    await fixture.store.install(
      await createSource(fixture, { id: 'order-skill', version: '0.2.0' }),
    );

    await fixture.store.remove('order-skill');

    expect(await fixture.store.list()).toEqual([]);
    await expect(fixture.store.get('order-skill')).rejects.toMatchObject({
      code: 'MODULE_NOT_FOUND',
    });
  });

  it('resolves pinned module versions from the store', async () => {
    const fixture = await createFixture();
    await fixture.store.install(
      await createSource(fixture, { id: 'order-skill', version: '0.1.0' }),
    );
    await fixture.store.install(
      await createSource(fixture, { id: 'other-skill', version: '0.1.0' }),
    );

    const resolved = await fixture.store.resolve({
      'order-skill': '0.1.0',
      'other-skill': '0.1.0',
    });
    expect(resolved.map((manifest) => manifest.id)).toEqual(['order-skill', 'other-skill']);

    await expect(fixture.store.resolve({ 'order-skill': '9.9.9' })).rejects.toMatchObject({
      code: 'MODULE_VERSION_NOT_FOUND',
    });
    await expect(fixture.store.resolve({ 'missing-skill': '0.1.0' })).rejects.toMatchObject({
      code: 'MODULE_NOT_FOUND',
    });
  });

  it('reports module state that points at a version that is not installed', async () => {
    const fixture = await createFixture();
    await fixture.store.install(
      await createSource(fixture, { id: 'order-skill', version: '0.1.0' }),
    );
    await writeFile(
      join(fixture.root, 'state.yaml'),
      stringifyYaml({
        schemaVersion: 1,
        modules: [{ id: 'order-skill', enabled: true, activeVersion: '9.9.9' }],
      }),
    );

    await expect(fixture.store.list()).rejects.toMatchObject({
      code: 'MODULE_STATE_INVALID',
    });
  });
});
