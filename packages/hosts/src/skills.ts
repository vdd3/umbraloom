/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

export interface HostSkillDefinition {
  readonly name: string;
  readonly description: string;
  readonly instructions: string;
}

export const HOST_SKILLS: readonly HostSkillDefinition[] = [
  {
    name: 'umbraloom-core-access',
    description:
      'Use when you need to locate or read the local Umbraloom Core, understand its layout, or choose between direct file reads and CLI queries.',
    instructions: `# Local Core access

Umbraloom keeps its authoritative state in a local folder-based Core. Read it directly when the host has filesystem access; use the CLI for derived state and for every write.

1. Run \`umbraloom core path\` from the project to print the local Core directory.
2. Run \`umbraloom status\` to identify the current Core, project, and selected delivery.
3. Read relevant records with the host's file tools. Start with \`core.yaml\`, the project record, \`deliveries/<id>/delivery.yaml\`, \`deliveries/<id>/workflow.yaml\`, \`specs/<id>/meta.yaml\`, the current \`vNNNN.yaml\` spec version, \`changes/<id>/change.yaml\`, \`sources/\`, \`tasks/\`, \`evidence/\`, and \`knowledge/\`.
4. Never edit, move, or delete Core files directly. All writes go through \`umbraloom\` CLI commands.
5. Do not read or modify \`.locks/\`. Do not treat local path data as shared Core content.

## Derived state

Use the CLI instead of reimplementing its logic:

- \`umbraloom status\` for the current project, selected delivery, stage, and counts;
- \`umbraloom stage list\` and \`umbraloom stage show\` for stage gates;
- \`umbraloom spec list\` and \`umbraloom spec show <spec-id>\` for specifications;
- \`umbraloom change show <change-id>\` for targets, plans, plan warnings, evidence, events, and trace links;
- \`umbraloom recall <query>\` for cross-delivery memory;
- \`umbraloom task list\` for onboarding tasks.

The host's own tools, MCP servers, CLI commands, and skills remain responsible for accessing remote sources and fetching content.`,
  },
  {
    name: 'umbraloom-memory',
    description:
      'Use when starting a requirement, recalling prior decisions, managing durable knowledge, inspecting sources and snapshots, or reviewing verification evidence.',
    instructions: `# Requirement memory

Before drafting a new requirement or change, check what the Core already knows.

- Run \`umbraloom recall <query>\` to search archived deliveries, specs, sources, and confirmed knowledge.
- Use \`umbraloom knowledge list\`, \`knowledge show <id>\`, \`knowledge confirm <id>\`, and \`knowledge supersede <id>\` to curate durable decisions.
- Use \`umbraloom source add\`, \`source capture\`, \`source import\`, \`source list\`, and \`source show\` for links, metadata, access hints, and immutable snapshots.
- Use \`umbraloom change show <id>\` to inspect optional verification evidence. Evidence is audit material and never blocks verification.
- When reading the local Core directly, use the \`umbraloom-core-access\` instructions and treat the files as read-only.

Remote content is fetched with the host's own tools, MCP servers, CLI commands, or skills. Record the reference and, when useful, a text snapshot in the Core. Writes go through the CLI.`,
  },
  {
    name: 'umbraloom-delivery',
    description:
      'Use when planning, implementing, revising, verifying, or archiving a requirement in Umbraloom.',
    instructions: `# Delivery workflow

Specs are the source of truth. The default stage plan is framework-first:

\`requirements → system-analysis → framework → fill → verify\`

- Use \`umbraloom stage list\` and \`stage show\` to inspect the current gate.
- Draft Changes with \`umbraloom change create\`. The Change lifecycle is \`proposed → applied → verified → merged\`.
- \`change apply\` starts implementation. \`change verify\` verifies the implementation and merges the current targets into specs.
- Change tasks are a living, spec-referenced implementation plan. Derive or revise them with \`umbraloom change revise\`. Plan coverage and completion are advisory; they never block verification.
- After user feedback, revise the existing Change while it is active. After it is merged, create a new Change for follow-up work.
- Use \`umbraloom change evidence\` for optional verification evidence before verification when useful.
- \`umbraloom delivery archive\` is the terminal completion action. It requires every stage done, every Change merged, and no open tasks; an optional completion note is allowed.
- Read stage and Change state through the CLI, not by writing Core files.`,
  },
];
