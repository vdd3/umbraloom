# ADR 0006: Local module store, capability inventory, and delivery pinning

- Status: accepted
- Date: 2026-12-15
- Related: [ADR 0007](0007-host-adapters-and-semantic-skills.md) (host export of semantic skills)

## Context

P3 introduces detachable, versioned capabilities: host adapters, semantic skills, source connectors, gates, reports, and later storage backends. These capabilities must be installable without making the engine depend on each one, must expose what they provide, and must let a delivery pin exact versions for reproducibility. The Core is shared and may be served by Git or a network folder, while installed module packages are machine-local. P3 also has to avoid becoming a remote catalog or a code-execution sandbox too early.

## Decision

- Define a module as a directory with `module.yaml`. The manifest declares `schemaVersion: 1`, an ID, a name, a semantic version, a type, an optional description, and at least one dot-namespaced capability.
- Use a local module store at `$UMBRALOOM_HOME/modules/`. Installing copies the module directory into `modules/<module-id>/<version>/`; installed versions are immutable.
- Keep local activation state in `modules/state.yaml` as `{ enabled, activeVersion }` per module. The first installed version is enabled and active. Installing another version does not switch the active version; `enable` switches explicitly. `disable` hides the module from the capability inventory without deleting versions.
- Build the capability inventory from the active version of each enabled module. Duplicate capability IDs across modules are reported as separate providers; P3 does not resolve provider conflicts.
- Keep version pins in the Core on each delivery as `moduleVersions: { moduleId: version }`. The CLI validates that a version is installed before pinning. The engine validates IDs and versions, persists the map, and appends `delivery.module-pinned` / `delivery.module-unpinned` events.
- Do not change local enablement or the active version when pinning. A delivery pin is a version requirement; each machine controls which modules are installed and enabled.
- Provide `ModuleStore.resolve(moduleVersions)` to verify that pinned versions exist locally and return their manifests. P4 host integration uses the same pin map when exporting semantic skill versions; the resolver remains available for loading exact versions. P3 does not execute modules.
- Defer module dependencies, conflict resolution, configuration and secrets, remote catalogs, signatures, and per-Core module synchronization.

## Consequences

- The Core remains small and backend-agnostic: it stores pins and capabilities references, not module payloads. A team can share a delivery's module versions without sharing binaries.
- Reproducibility depends on each machine having the pinned versions installed. Until the P8 catalog exists, installation is manual and local.
- Multiple versions can coexist, so one delivery can pin an older version while another uses a newer one. The active version is only the local default and the source of the global capability inventory.
- Removing the active version requires switching or disabling first, which prevents accidental loss of the default implementation while preserving explicit whole-module removal.
- The manifest's `schemaVersion` and type enum provide extension points for host and connector metadata without coupling the P3 engine to those modules.
- The module store is not a sandbox. Trust in a module and the handling of its configuration and execution remain responsibilities of later host and connector layers.
