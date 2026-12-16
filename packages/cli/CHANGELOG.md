# @umbraloom/cli

## 0.3.0

### Minor Changes

- a66d3ba: Add source links, access hints, and immutable text snapshots; local source import and watch; project onboarding tasks with delivery-level archive; typed stage specs with test-analysis/test-case verification; a simplified Change lifecycle without approval or per-change archive; live spec-referenced task plans with `change revise` and non-blocking diagnostics; a host `revise` command for user feedback; short options for common CLI inputs including `init -p/-t`; and a read-only `umbraloom mcp` interface with plan and spec access.

### Patch Changes

- Updated dependencies [a66d3ba]
  - @umbraloom/engine@0.3.0
  - @umbraloom/hosts@0.3.0

## 0.2.0

### Minor Changes

- 2938032: Add the P5 delivery stage workflow: a default framework-first stage plan, deterministic stage gates over specs and open changes, explicit advancement, re-entry with downstream reset, stage events and persistence, CLI stage commands, and native host command surfaces for staging.

### Patch Changes

- Updated dependencies [2938032]
  - @umbraloom/engine@0.2.0
  - @umbraloom/hosts@0.2.0

## 0.1.0

### Minor Changes

- 1ab41c0: Add the local index, personal and team Cores, folder-backed storage with locking, project pointers, and the P1 CLI commands.
- 525fcae: Add deliveries, versioned specs, the change lifecycle with approval hashes, events, traces, knowledge candidates, and local delivery selection.
- 9985fce: Add the local module system with versioned module manifests, a local module store, capability inventory, delivery module version pinning, and module CLI commands.
- 3e58520: Add Claude Code, Codex, Qoder, and DeepSeek Harness host integration with native command surfaces, semantic skill validation and export, delivery-pin-aware skill installation, and host management CLI commands.

### Patch Changes

- Updated dependencies [96f1681]
- Updated dependencies [1ab41c0]
- Updated dependencies [525fcae]
- Updated dependencies [9985fce]
- Updated dependencies [3e58520]
  - @umbraloom/engine@0.1.0
  - @umbraloom/hosts@0.1.0
