# Modules, Capabilities, and Version Pinning

P3 adds the local module system: a manifest contract, a local module store, a capability inventory, and delivery-level version pinning. It does not execute modules or load host adapters. P4 can export semantic-skill modules into host projects without executing them; connectors arrive in later phases.

Install the CLI with `npm install -g @umbraloom/cli`; from a built checkout, use `node packages/cli/dist/index.js` in place of `umbraloom` in the examples below.

## Two authorities

Module data is deliberately split between the shared Core and the local machine:

- **Core**: `deliveries/<delivery-id>/delivery.yaml` records the versions a delivery pins. Pins are part of the delivery and can be shared through a team Core.
- **Local machine**: `$UMBRALOOM_HOME/modules/` stores the installed module packages and local activation state. It is not part of any Core and is not shared automatically.

A team member who receives a delivery with pinned modules installs the same versions locally. Later, a module catalog can automate that step; P3 installs from local directories only.

## Local module store

```text
$UMBRALOOM_HOME/
  modules/
    state.yaml
    <module-id>/
      <version>/
        module.yaml
        ...module files
```

`state.yaml` records which installed version is active and whether the module is enabled:

```yaml
schemaVersion: 1
modules:
  - id: order-skill
    enabled: true
    activeVersion: 0.1.0
```

Installed versions are discovered from the directory layout. A module directory must contain `module.yaml` at its root.

### Lifecycle

- `install` copies a local module directory into `modules/<module-id>/<version>/`. Installed versions are immutable; installing the same version again is an error.
- The first installed version becomes the active, enabled version. Installing another version does not change the active version.
- `enable` re-enables the active version. With a version argument, it switches the active version and enables it; before any state exists, it chooses the newest installed version.
- `disable` keeps installed versions but removes the module from the capability inventory.
- `remove` removes one installed version. The active version cannot be removed while other versions remain; switching the active version first is required. Omitting the version removes the whole module.
- `list` and `show` include installed versions even when the module is disabled.

The module store is machine-local. Losing it does not change a Core's pins; reinstall the pinned versions to restore local availability.

## Module manifest

Every module has a `module.yaml`:

```yaml
schemaVersion: 1
id: yuque-connector
name: Yuque connector
version: 0.1.0
type: source-connector
description: Read Yuque documents as sources for Umbraloom.
capabilities:
  - id: source.yuque
    description: Read Yuque documents.
```

Fields:

- `schemaVersion` must be `1`.
- `id` is a lowercase slug and identifies the module.
- `name` is the display name.
- `version` is a semantic version: `major.minor.patch`, with optional pre-release and build metadata.
- `type` is one of `host-adapter`, `semantic-skill`, `source-connector`, `gate`, `report`, `storage`, or `other`.
- `description` is optional.
- `capabilities` contains at least one capability. Capability IDs are lowercase dot-separated segments, for example `skill.requirements`, `source.yuque`, or `host.claude-code`. Capability IDs must be unique within a module.

### Semantic skill modules

A module with `type: semantic-skill` must include a `SKILL.md` file at its package root. The file follows the Agent Skills format: YAML frontmatter with `name` and `description`, followed by Markdown instructions.

```markdown
---
name: order-skill
description: Handle order workflows.
---

Read the delivery specs and follow the order checklist before changing code.
```

- The frontmatter `name` must equal the module ID.
- The frontmatter name must be lowercase letters, digits, and single hyphens, and must match the skill directory name used by a host.
- The Markdown instruction body must not be empty.
- `module install` rejects semantic skill packages that do not satisfy these rules with `SEMANTIC_SKILL_INVALID`.

P4 host adapters copy enabled semantic skill packages into a host's skill directory. Other module types may add their own payloads in later phases.

## Capability inventory

`umbraloom module capabilities` lists capabilities provided by **enabled modules at their active versions**:

```text
skill.order  order-skill@0.1.0  [semantic-skill]  Handle order workflows
```

The engine exposes the same inventory through `ModuleStore.capabilities()`. Disabled modules are not included. Two modules may advertise the same capability ID; P3 reports each provider separately and does not resolve provider conflicts.

## Delivery version pinning

A delivery's `moduleVersions` map records exact versions:

```yaml
schemaVersion: 1
id: order-refunds
name: Order refunds
projectIds:
  - backend
moduleVersions:
  order-skill: 0.1.0
```

Pinning commands validate that the version is installed locally before writing:

```bash
umbraloom module pin order-skill 0.1.0
umbraloom module pin order-skill 0.2.0 --delivery order-refunds
umbraloom module unpin order-skill
umbraloom delivery show order-refunds
```

Without `--delivery`, pin and unpin use the selected delivery for the current Core/project context. Re-pinning a module replaces its version. Pinning does not change local enablement or the active version. Each change produces a `delivery.module-pinned` or `delivery.module-unpinned` event in the Core.

The engine also exposes `ModuleStore.resolve(moduleVersions)`, which returns the installed manifests for a pin map and fails when a pinned version is not installed. P4 host integration applies these pins when exporting semantic skill versions. Enablement and active-version selection remain local module-store settings.

P3 records pins and validates installed versions; it does not run modules. P4 uses pins to select semantic skill content for a host, but module execution remains a later concern.

## Commands

```bash
umbraloom module install ./path/to/module
umbraloom module list
umbraloom module show order-skill
umbraloom module show order-skill 0.1.0
umbraloom module enable order-skill
umbraloom module enable order-skill 0.2.0
umbraloom module disable order-skill
umbraloom module remove order-skill 0.1.0
umbraloom module remove order-skill
umbraloom module capabilities
umbraloom module pin order-skill 0.1.0
umbraloom module unpin order-skill
umbraloom delivery show order-refunds
```

`module` commands that only inspect or change the local store do not need a Core. `pin` and `unpin` resolve the current Core and delivery context.

## Boundaries

P3 intentionally does not include:

- module execution, sandboxing, or loading installable host-adapter modules (P4 ships first-party host adapters in `@umbraloom/hosts`);
- module dependencies, conflict resolution, or capability negotiation;
- remote catalogs, downloads, signatures, or provenance verification;
- per-Core module installation or syncing;
- module configuration, secrets, or runtime permissions.

Those concerns belong to the host, stage, connector, and catalog phases. The module manifest uses `schemaVersion` so the contract can evolve explicitly.
