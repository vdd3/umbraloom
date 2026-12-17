---
name: 'umbraloom-core-access'
description: 'Use when you need to locate or read the local Umbraloom Core, understand its layout, or choose between direct file reads and CLI queries.'
---

# Local Core access

Umbraloom keeps its authoritative state in a local folder-based Core. Read it directly when the host has filesystem access; use the CLI for derived state and for every write.

1. Run `umbraloom core path` from the project to print the local Core directory.
2. Run `umbraloom status` to identify the current Core, project, and selected delivery.
3. Read relevant records with the host's file tools. Start with `core.yaml`, the project record, `deliveries/<id>/delivery.yaml`, `deliveries/<id>/workflow.yaml`, `specs/<id>/meta.yaml`, the current `vNNNN.yaml` spec version, `changes/<id>/change.yaml`, `sources/`, `tasks/`, `evidence/`, and `knowledge/`.
4. Never edit, move, or delete Core files directly. All writes go through `umbraloom` CLI commands.
5. Do not read or modify `.locks/`. Do not treat local path data as shared Core content.

## Derived state

Use the CLI instead of reimplementing its logic:

- `umbraloom status` for the current project, selected delivery, stage template, and counts;
- `umbraloom stage list` and `umbraloom stage show` for the stage template and recommended document kinds;
- `umbraloom spec list` and `umbraloom spec show <spec-id>` for specifications and their basis;
- `umbraloom spec stale` and `umbraloom spec impact <spec-id>` for stale or downstream specifications;
- `umbraloom change show <change-id>` for targets, plans, plan warnings, evidence, events, and trace links;
- `umbraloom recall <query>` for cross-delivery memory;
- `umbraloom task list` for onboarding tasks.

The host's own tools, MCP servers, CLI commands, and skills remain responsible for accessing remote sources and fetching content.
