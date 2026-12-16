/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolve } from 'node:path';
import type { Command } from 'commander';
import type { ModuleStatus } from '@umbraloom/engine';
import type { CliCommand, CommandContext } from './command';
import { resolveCwdScope, resolveSelectedDeliveryId } from './scope';

interface PinOptions {
  delivery?: string;
}

export class ModuleCommand implements CliCommand {
  readonly name = 'module';
  readonly description = 'Manage local capability modules.';

  attach(program: Command, context: CommandContext): void {
    const module = program.command(this.name).description(this.description);

    module
      .command('install <path>')
      .description('Install a module from a local directory into the module store.')
      .action(async (sourcePath: string) => {
        const manifest = await context.runtime.moduleStore.install(
          resolve(context.cwd, sourcePath),
        );
        const status = (await context.runtime.moduleStore.list()).find(
          (item) => item.id === manifest.id,
        );
        const activation =
          status?.enabled && status.activeVersion === manifest.version
            ? 'enabled as active version'
            : `active version remains ${status?.activeVersion ?? 'none'}`;
        console.log(
          `Installed module "${manifest.name}" (${manifest.id}) version ${manifest.version} [${manifest.type}]; ${activation}.`,
        );
      });

    module
      .command('list')
      .description('List installed modules, versions, and enabled state.')
      .action(async () => {
        const modules = await context.runtime.moduleStore.list();
        if (modules.length === 0) {
          console.log('No modules are installed.');
          return;
        }

        for (const item of modules) {
          printModuleLine(item);
        }
      });

    module
      .command('show <moduleId> [version]')
      .description('Show a module manifest, installed versions, and capabilities.')
      .action(async (moduleId: string, version?: string) => {
        const manifest = await context.runtime.moduleStore.get(moduleId, version);
        const status = (await context.runtime.moduleStore.list()).find(
          (item) => item.id === moduleId,
        );

        console.log(`Module: ${manifest.id}`);
        console.log(`Name: ${manifest.name}`);
        console.log(`Selected version: ${manifest.version}`);
        console.log(`Type: ${manifest.type}`);
        console.log(`Description: ${manifest.description || '(none)'}`);
        if (status) {
          console.log(
            `Installed versions: ${status.versions.map((item) => item.version).join(', ')}`,
          );
          console.log(`Active version: ${status.activeVersion ?? '(none)'}`);
          console.log(`Status: ${status.enabled ? 'enabled' : 'disabled'}`);
        }
        console.log('Capabilities:');
        for (const capability of manifest.capabilities) {
          console.log(`  ${capability.id}: ${capability.description}`);
        }
      });

    module
      .command('enable <moduleId> [version]')
      .description('Enable a module or switch its active installed version.')
      .action(async (moduleId: string, version?: string) => {
        const status = await context.runtime.moduleStore.enable(moduleId, version);
        console.log(`Enabled module "${status.id}" at version ${status.activeVersion}.`);
      });

    module
      .command('disable <moduleId>')
      .description('Disable a module while keeping its installed versions.')
      .action(async (moduleId: string) => {
        const status = await context.runtime.moduleStore.disable(moduleId);
        console.log(`Disabled module "${status.id}".`);
      });

    module
      .command('remove <moduleId> [version]')
      .description('Remove one installed version, or the whole module when version is omitted.')
      .action(async (moduleId: string, version?: string) => {
        await context.runtime.moduleStore.remove(moduleId, version);
        console.log(
          version
            ? `Removed module "${moduleId}" version ${version}.`
            : `Removed module "${moduleId}" and all installed versions.`,
        );
      });

    module
      .command('capabilities')
      .description('List capabilities provided by enabled modules at their active versions.')
      .action(async () => {
        const capabilities = await context.runtime.moduleStore.capabilities();
        if (capabilities.length === 0) {
          console.log('No capabilities are enabled.');
          return;
        }

        for (const capability of capabilities) {
          console.log(
            `${capability.id}  ${capability.moduleId}@${capability.moduleVersion}  [${capability.moduleType}]  ${capability.description}`,
          );
        }
      });

    module
      .command('pin <moduleId> <version>')
      .description('Pin an installed module version on a delivery.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (moduleId: string, version: string, options: PinOptions) => {
        const scope = await resolveCwdScope(context);
        const deliveryId = await resolveSelectedDeliveryId(context, scope, options.delivery);
        await context.runtime.moduleStore.get(moduleId, version);
        const delivery = await context.runtime.deliveries.pinModule(
          scope.core,
          deliveryId,
          moduleId,
          version,
        );
        console.log(`Pinned module "${moduleId}@${version}" to delivery "${delivery.id}".`);
      });

    module
      .command('unpin <moduleId>')
      .description('Remove a module pin from a delivery.')
      .option('-d, --delivery <id>', 'Delivery ID (defaults to the selected delivery)')
      .action(async (moduleId: string, options: PinOptions) => {
        const scope = await resolveCwdScope(context);
        const deliveryId = await resolveSelectedDeliveryId(context, scope, options.delivery);
        const before = await context.runtime.deliveries.get(scope.core, deliveryId);
        const wasPinned = before.moduleVersions[moduleId] !== undefined;
        await context.runtime.deliveries.unpinModule(scope.core, deliveryId, moduleId);
        console.log(
          wasPinned
            ? `Unpinned module "${moduleId}" from delivery "${deliveryId}".`
            : `Module "${moduleId}" was not pinned to delivery "${deliveryId}".`,
        );
      });
  }
}

function printModuleLine(status: ModuleStatus): void {
  const marker = status.enabled ? '*' : ' ';
  const active = status.versions.find((item) => item.version === status.activeVersion);
  const type = active?.type ?? status.versions[0]?.type ?? 'unknown';
  const versions = status.versions.map((item) => item.version).join(', ');
  console.log(
    `${marker} ${status.id}  ${status.enabled ? 'enabled' : 'disabled'}  active: ${status.activeVersion ?? '-'}  [${type}]  versions: ${versions}`,
  );
}
