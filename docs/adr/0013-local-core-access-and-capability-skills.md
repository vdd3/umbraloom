# ADR 0013: Local Core access and built-in capability skills

- Status: accepted; user-level host registration and semantic-skill removal are superseded by [ADR 0017](0017-global-host-branch-binding-and-business-logic.md)
- Date: 2026-12-16
- Related: [ADR 0007](0007-host-adapters-and-semantic-skills.md), [ADR 0012](0012-remove-mcp-and-use-local-core.md), [ADR 0014](0014-local-core-replica-and-sync.md), [ADR 0016](0016-skill-source-directory.md)

## Context

With the Umbraloom MCP server removed, hosts need a clear, lightweight way to read the local Core. The Core is intentionally folder-based, and a host with filesystem access can read it with its own tools. At the same time, one broad "do everything" skill would have a wide trigger, load unnecessary instructions, and mix concerns such as Core reading, memory, delivery workflow, and future synchronization.

The Core also needs to stay protected from accidental direct writes. The CLI must remain the validation and write boundary.

## Decision

- Add `umbraloom core path` to print the local Core directory for the current project context.
- Hosts may read local Core files directly as read-only data. They must use the CLI for derived state, validation, and all writes.
- Add built-in, command-independent capability skills, starting with:
  - `umbraloom-core-access`: local Core discovery, layout, selection, direct-read rules, and derived CLI queries;
  - `umbraloom-memory`: recall, knowledge, sources/snapshots, and evidence;
  - `umbraloom-delivery`: stage, spec, Change, plan, verification, and archive guidance.
- Keep the workflow commands/command skills as explicit user-invoked actions. Do not duplicate every command as another capability skill.
- Install the capability skills through `host install` as generated host skills, not as user module packages. Track them separately from semantic skills and user-managed files.
- Add the `umbraloom-sync` capability skill with the local-replica synchronization workflow in [ADR 0014](0014-local-core-replica-and-sync.md).
- Do not re-add an Umbraloom MCP server. Hosts may still use their own external MCP servers as tools for remote sources.

## Consequences

- Hosts can use local file reads for straightforward Core inspection and CLI queries for computed or validated state.
- Skill responsibilities are separated and host-selectable; command prompts stay action-oriented.
- `host install`, `host status`, and `host remove` manage capability skills alongside commands and semantic skills.
- Direct read is a trust boundary based on host filesystem permissions. Core writes remain CLI-only by convention and tool guidance.
- Synchronization remains a separate design and implementation in [ADR 0014](0014-local-core-replica-and-sync.md); this ADR establishes local access and the initial capability-skill generation.
