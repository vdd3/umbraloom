# ADR 0012: Remove the MCP server and use local Core access

- Status: accepted
- Date: 2026-12-16
- Related: [ADR 0009](0009-sources-projects-and-mcp.md), [ADR 0010](0010-live-plan-revisions.md), [ADR 0011](0011-memory-recall-evidence-and-custom-plans.md)

## Context

P6 introduced a minimal read-only MCP server. P7 extended it with knowledge, recall, and plan context. The intended deployment is local-first: a user works against a local Core and can later synchronize it with a team Core. Under that model, the host can read the local Core through its own file tools or use the CLI for derived operations. A separate MCP process is an additional protocol layer rather than a required source of truth.

The user also preferred an OpenSpec-like host model: skill instructions describe how to read the local artifacts, while the CLI owns validation and writes. MCP tool calls add another tool surface and may increase context overhead. The sync direction is still being designed; direct local access should not depend on MCP.

## Decision

- Remove the `umbraloom mcp` command, the MCP server implementation, MCP tests, and the MCP SDK dependency from the CLI.
- Remove MCP-specific instructions from generated host prompts. Hosts may still use their own external MCP servers as tools for reading remote content; that is different from Umbraloom exposing its own MCP server.
- Keep the Core as the source of truth. Hosts read local Core files or query the CLI; writes remain CLI operations.
- Use focused capabilities in host commands and skills rather than one broad skill. The skills explain local Core discovery, read-only access, memory/recall, delivery workflow, and sync/conflict handling.
- Future team synchronization will publish and refresh a local replica; the host does not connect directly to a remote Core.
- Do not remove the Core structured storage model. The change is to the host access transport, not to Core records.

## Consequences

- The CLI package no longer carries the MCP SDK and protocol surface.
- `@umbraloom/engine` and `@umbraloom/hosts` lose MCP-specific context/tool adapters.
- Host integrations must instruct agents to discover the local Core path and use host file tools or the CLI. A server-side MCP layer is no longer a supported Umbraloom feature.
- The direct local access and future replica sync still require clear path discovery, read-only rules, and conflict handling; removing MCP does not by itself implement synchronization.
