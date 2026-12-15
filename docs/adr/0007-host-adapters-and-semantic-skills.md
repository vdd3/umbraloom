# ADR 0007: Host adapters, generated command surfaces, and semantic skill export

- Status: accepted
- Date: 2026-12-15
- Related: [ADR 0006](0006-module-store-and-pinning.md) (module store and version pinning)

## Context

P4 must let Claude Code and Codex drive Umbraloom from their native interfaces without moving work into a separate tool. The workflow is command-driven and the engine must stay independent of any host. Both hosts support Markdown-based agent skills; Claude Code also exposes project slash commands, while Codex loads project skills from the shared `.agents/skills` directory.

P3 introduced versioned module packages with a `semantic-skill` type. P4 needs to make those modules available to a host while preserving delivery-level version pins, local enablement, and the offline, deterministic behavior of the Core. Stage specifications and framework-first delivery remain P5.

## Decision

- Add a separate `@umbraloom/hosts` package. The engine remains independent of host implementations; the CLI composes the host service with the module store and delivery context.
- Ship Claude Code and Codex adapters as first-party code in P4. P3's `host-adapter` module type is reserved for future installable adapters.
- Define a host adapter contract for command rendering, host skill directories, and managed paths. Project integration is local and managed through `HostIntegrationService`.
- Generate six native command surfaces from shared command definitions: `status`, `propose`, `approve`, `apply`, `verify`, and `archive`. They map to the current P2 lifecycle, invoke the `umbraloom` CLI, and preserve approval and lifecycle gates. P5 can extend or replace these prompts as stage behavior lands.
- Render Claude Code project commands at `.claude/commands/umbraloom/<command>.md` and Codex command skills at `.agents/skills/umbraloom-<command>/SKILL.md`.
- Require `semantic-skill` modules to contain a valid `SKILL.md`; validate frontmatter and require its `name` to equal the module ID at module install and again during host sync.
- Export enabled semantic skill modules into host skill directories. Use the selected delivery's `moduleVersions` pin for a module when present; otherwise use the module's active version. Disabled modules are not exported.
- Record generated command directories and semantic skill directories in `.umbraloom/hosts/<host-id>.yaml`. Installation is project-local, idempotent, refuses to overwrite unmanaged paths, and removes managed directories that are no longer desired. Removal only deletes directories listed in that state.
- Keep generated files free of host-specific machine paths and timestamps. The team may commit generated files or regenerate them locally after changing the selected delivery or module pins.
- Do not add user-level host installation, remote skill downloads, host-adapter module loading, dynamic module execution, or MCP in P4.

## Consequences

- Host integration is versionable alongside the project, while installed semantic skill packages remain machine-local module-store content.
- A selected delivery can reproduce exact semantic skill content during host installation. Switching the delivery or its pins requires rerunning `umbraloom host install <host-id>`.
- Built-in adapters are coupled to host file layout only in the adapter package; changes to Claude Code or Codex formats are local adapter updates.
- Unmanaged host files are never overwritten silently. A conflict requires the user to move the existing path or remove it before installing the integration.
- Host command prompts contain workflow guidance that evolves with the lifecycle and stages. They are not a security boundary; approval and verification still depend on explicit user interaction and the deterministic Core state machine.
- P5 can add stage semantics on top of the same generated surfaces without changing the Core or module contract.
