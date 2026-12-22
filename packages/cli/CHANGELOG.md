# @umbraloom/cli

## 0.8.0

### Minor Changes

- e5f07b8: Add project-level host initialization. `umbraloom host init <host-id>` and `host init --all` copy the full workflow and capability skill set into project-scoped host directories for globally installed hosts, while `umbraloom init --host <host-id>` provides a convenience path. Missing global installations produce install guidance, and project state is recorded under `.umbraloom/hosts/`.

### Patch Changes

- Updated dependencies [e5f07b8]
  - @umbraloom/hosts@0.8.0

## 0.7.0

### Minor Changes

- c89b214: Add user-level host adapters for Cursor, GitHub Copilot CLI, Gemini CLI, Windsurf, OpenCode, Kiro, JetBrains Junie, and Factory Droid, plus the shared `umbraloom-guide` capability skill and supported-agent documentation.

### Patch Changes

- Updated dependencies [c89b214]
  - @umbraloom/hosts@0.7.0

## 0.6.0

### Minor Changes

- 072a7ca: Register host commands and capability skills globally, bind Delivery selection per Git branch, remove semantic-skill modules and host export, and add Core-level versioned Business Logic with archive-time deltas and knowledge summaries.

### Patch Changes

- Updated dependencies [072a7ca]
  - @umbraloom/engine@0.6.0
  - @umbraloom/hosts@0.6.0

## 0.5.0

### Minor Changes

- 707d499: Make delivery stages read-only templates without statuses or gates, add specification basis pins with direct and transitive impact/staleness queries, and update Changes, archive, CLI, and host prompts for iteration at any time.
- 101d105: Source built-in capability skills from top-level `skills/<name>/SKILL.md` folders, package them with host builds, and add `umbraloom host skills` for discovery.

### Patch Changes

- Updated dependencies [707d499]
- Updated dependencies [101d105]
  - @umbraloom/engine@0.5.0
  - @umbraloom/hosts@0.5.0

## 0.4.0

### Minor Changes

- 40fa617: Add durable knowledge status management, deterministic cross-archived recall, optional verification evidence, custom per-delivery stage plans, and optional delivery completion notes. Expose knowledge, recall, evidence, and plan context through the CLI and host prompts; keep evidence and plan completeness non-blocking. Remove the Umbraloom MCP server, its SDK dependency, and MCP-specific host instructions; hosts use local Core access, the CLI, and skills.
- 227931f: Add `umbraloom core path` for local Core discovery and install three built-in capability skills with host integrations: `umbraloom-core-access`, `umbraloom-memory`, and `umbraloom-delivery`. Keep workflow commands as explicit user-invoked actions and keep Core writes on the CLI.
- 7c6874e: Add local Core replicas and whole-Core synchronization with `core clone` and `core sync`. Support shared-folder and Git transports, `--pull`/`--push`/`--status`, conflict workspaces resolved by a host agent, and the `umbraloom-sync` capability skill.

### Patch Changes

- Updated dependencies [40fa617]
- Updated dependencies [227931f]
- Updated dependencies [7c6874e]
  - @umbraloom/engine@0.4.0
  - @umbraloom/hosts@0.4.0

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
