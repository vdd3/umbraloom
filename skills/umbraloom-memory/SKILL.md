---
name: 'umbraloom-memory'
description: 'Use when starting a requirement, recalling prior decisions, managing durable knowledge, inspecting sources and snapshots, or reviewing verification evidence.'
---

# Requirement memory

Before drafting a new requirement or change, check what the Core already knows.

- Run `umbraloom recall <query>` to search archived deliveries, specs, sources, and confirmed knowledge.
- Use `umbraloom knowledge list`, `knowledge show <id>`, `knowledge confirm <id>`, and `knowledge supersede <id>` to curate durable decisions.
- Use `umbraloom source add`, `source capture`, `source import`, `source list`, and `source show` for links, metadata, access hints, and immutable snapshots.
- Use `umbraloom change show <id>` to inspect optional verification evidence. Evidence is audit material and never blocks verification.
- When reading the local Core directly, use the `umbraloom-core-access` instructions and treat the files as read-only.

Remote content is fetched with the host's own tools, MCP servers, CLI commands, or skills. Record the reference and, when useful, a text snapshot in the Core. Writes go through the CLI.
