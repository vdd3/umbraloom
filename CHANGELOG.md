# Changelog

All notable changes to Umbraloom will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- P0 engineering scaffold: pnpm workspace, engine, CLI, and test-kit packages.
- CLI entry point with planned command shells and dependency composition.
- Testing foundation with a temporary directory helper, fake clock, and sequential ID generator.
- Apache-2.0 license, bilingual README, community files, CI, and release scaffolding.
- P1 local index and folder storage backend with file-based locking.
- Personal and team Core creation, joining, listing, and default-Core switching.
- Project attachment through `.umbraloom/project.yaml`, upward pointer resolution, and Core-side project records.
- CLI commands for Core and project management, plus a `doctor` command.
- P2 delivery kernel with active/archived deliveries and project membership.
- Versioned delivery and project specs with scoped metadata and change provenance.
- Change lifecycle with approval content hashes, implementation/verification state, base-version checks, and multi-spec archive merging.
- Append-only event and trace logs, plus knowledge candidate storage.
- Local delivery selection per Core/project, with auto-selection, archived-delivery cleanup, and stale-selection handling.
- CLI commands for delivery, change, spec, and status workflows.
- P3 local module store with a versioned `module.yaml` contract, capability metadata, and immutable installed versions.
- Module activation and capability inventory based on the active version of enabled modules, with a resolver for pinned versions.
- Delivery module version pinning with CLI commands and `delivery.module-pinned` / `delivery.module-unpinned` events.
- CLI commands for module installation, inspection, activation, removal, capability listing, pinning, and delivery details.
- P4 host integration package with Claude Code, Codex, Qoder, and DeepSeek Harness adapters and project-local managed command surfaces.
- Native host command surfaces for the current change lifecycle, with prompts that preserve approval and lifecycle gates.
- Semantic skill validation, host skill export, and delivery-pin-aware semantic skill installation.
- Host integration state manifests and CLI commands for listing, installing, inspecting, and removing host integrations.
- P5 delivery stage workflow with the default framework-first sequence `requirements → design → framework → fill → verify`.
- Stage plans, statuses, and stage specifications with deterministic gates over archived specs and open changes.
- Explicit stage advancement, re-entry from completed stages with downstream reset, stage state persistence, and `stage.completed` / `stage.reopened` events.
- CLI commands `stage list/show/next/reopen`, stage status in `status`, and host commands `stage`, `advance`, and `reopen`.
- Published `@umbraloom/engine`, `@umbraloom/hosts`, `@umbraloom/cli`, and `@umbraloom/test-kit` 0.1.0 to npm, with npm installation documentation.
- P6 source links, access hints, metadata, and immutable text snapshots with Core, delivery, and project scopes.
- Local source import and polling watch, plus CLI commands `source add/capture/import/watch/list/show`.
- Project addition at any stage with generated onboarding tasks and `task list/show/complete/cancel` commands.
- Delivery archive as the completed-requirement boundary, requiring all stages done, all changes merged, and no open tasks.
- Typed stage specs with `specKinds` and `specKindMode`, including the `system-analysis` stage and test-analysis/test-case verification.
- Live spec-referenced Change task plans: `change revise` updates title, targets, or tasks before merge; `change show` and `change verify` report plan diagnostics as non-blocking warnings.
- Host `revise` command for user feedback during implementation, plus updated `apply` and `verify` prompts.
- Short CLI options for common inputs, including `init -p/-t`, `-f` files, `-d` deliveries, `-p` projects, `-c` cores, and `-i` IDs.
- Host `verify` prompts now check for test analysis or test cases, and host `archive` targets the completed delivery instead of a change.
- P7 knowledge lifecycle with `knowledge add/list/show/confirm/supersede`, status events, and CLI knowledge browsing.
- Deterministic cross-archived `recall` across deliveries, specs, sources, and confirmed knowledge, with active/candidate options and CLI/host entry points.
- Optional verification evidence via `change evidence`, exposed in `change show`; evidence remains non-blocking.
- Custom per-delivery stage plans before any stage is done, with `stage plan show/set`, validation, and `stage.plan-set`; replacement after completion is rejected.
- Optional delivery completion notes on `delivery archive`.
- Host `recall` command plus updated host `propose`, `verify`, `archive`, and `stage` prompts for memory, evidence, notes, and custom plans.
- P8 local Core discovery through `umbraloom core path` and read-only local Core access guidance.
- Built-in capability skills `umbraloom-core-access`, `umbraloom-memory`, and `umbraloom-delivery`, generated by `host install` for all supported hosts and listed by `host status`.
- P8 local Core replicas with the same logical Core ID, whole-Core three-way synchronization, and `core clone` / `core sync` commands.
- Shared-folder and Git sync transports, with `--pull`, `--push`, and `--status` sync modes.
- Conflict workspaces with local/remote markers, `--continue` validation, and `--abort`; append-only event and trace logs merge automatically.
- `umbraloom-sync` built-in capability skill for host-assisted conflict resolution.
- P9 Core-led iteration: specification versions record `basis` references to specs, source snapshots, knowledge, and evidence.
- `spec stale` and `spec impact` commands for direct and transitive downstream impact, with basis pins and freshness checks.
- Stage templates remain as guidance only, without statuses or gates; custom templates can be changed at any time.
- Built-in capability skills now live as top-level `skills/<name>/SKILL.md` source folders and are packaged into host builds for injection.
- `umbraloom host skills` lists available built-in capability skills.
- P10 global host registration under user-level host directories, plus the host `setup` command and `umbraloom-preflight` capability skill.
- Branch-bound Delivery selection: one branch binds at most one Delivery, one Delivery can bind multiple branches, and `delivery use` binds explicitly.
- Core-level, versioned Business Logic with project attribution, initialization baselines, archive-time delivery deltas, `business show/apply` commands, and `baseVersion` conflict checks.
- Business Logic summaries projected into confirmed Core knowledge entries with `businessRuleId` links; removed rules supersede their projection.
- First-batch direct-use host adapters for Cursor, GitHub Copilot CLI, Gemini CLI, Windsurf, OpenCode, Kiro, JetBrains Junie, and Factory Droid, installed at user level.
- Shared `umbraloom-guide` capability skill and skill-based workflow commands for direct-use Agents, with dedicated [Supported Agents](docs/supported-agents.md) documentation.
- `umbraloom host init [hostId]` / `--all` project-level host initialization, copying the full workflow and capability skill set for globally installed hosts and recording project state under `.umbraloom/hosts/`.
- `umbraloom init --host <hostId>` convenience option for initializing a Core and project-level host content together.
- Project-level host path mappings for all supported hosts, including Cursor, Copilot CLI, Gemini CLI, Windsurf, OpenCode, Kiro, Junie, and Factory Droid.

### Changed

- Change lifecycle is now `proposed → applied → verified → merged`; approval and per-change archive were removed, and `change verify` merges spec targets as part of verification.
- Stage workflow schema v2 stores `specKinds` arrays and `specKindMode`; stage gates count non-merged changes as open.
- Delivery archive is now the only archive operation; completed deliveries remain in the Core as read-only requirements.
- Removed CLI commands `change approve` and `change archive`; host command surfaces are reduced accordingly.
- Removed the read-only MCP server, its CLI dependency, and MCP-specific host instructions; terminal host access uses the CLI, local Core files, and skills.
- Removed `stage next` and `stage reopen` (and host `advance`/`reopen`); requirements and specifications can be revised at any time through Changes.
- Delivery archive no longer requires stages to be done; stale specifications are advisory and do not block archive.
- Repositioned the project as a requirement delivery tool for AI agents, with Core as the basis and Spec as the axis; refreshed README diagrams and package descriptions.
- Added bilingual command reference documentation and macOS/Linux plus Windows quick-start examples.
- Host integration is global by default; `host init` adds an explicit full project-level mirror, `delivery create` no longer selects a Delivery automatically, and host archive workflows apply a Business Logic delta before archiving.

### Removed

- The previous implicit project-local host installation; project-level host content is now an explicit full mirror created by `host init`.
- The `semantic-skill` module type, semantic-skill validation, and host semantic-skill export.
- Project-level Delivery selection not tied to a branch; no migration layer is provided for this validation-stage change.

### Fixed

- Replaced a polynomial slug-trimming regular expression with linear hyphen scanning to address a CodeQL alert.
