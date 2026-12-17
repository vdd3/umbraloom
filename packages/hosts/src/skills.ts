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

- \`umbraloom status\` for the current project, selected delivery, stage template, and counts;
- \`umbraloom stage list\` and \`umbraloom stage show\` for the stage template and recommended document kinds;
- \`umbraloom spec list\` and \`umbraloom spec show <spec-id>\` for specifications and their basis;
- \`umbraloom spec stale\` and \`umbraloom spec impact <spec-id>\` for stale or downstream specifications;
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

Specs are versioned artifacts derived from Core basis. The default stage template is guidance only:

\`requirements → system-analysis → framework → fill → verify\`

- Use \`umbraloom stage list\` and \`stage show\` to inspect recommended document kinds. Stages have no status, gate, or progression.
- Draft Changes with \`umbraloom change create\`. The Change lifecycle is \`proposed → applied → verified → merged\`.
- \`change apply\` starts implementation. \`change verify\` verifies the implementation and merges the current targets into specs.
- Each target may include \`basis\` references to Core sources, knowledge, evidence, or upstream specifications. Verification pins their current versions.
- After a change, use \`umbraloom spec stale\` and \`umbraloom spec impact <spec-id>\` to find affected downstream documents. Update them through further Changes; stale specs are advisory and never block archive.
- Change tasks are a living, spec-referenced implementation plan. Derive or revise them with \`umbraloom change revise\`. Plan coverage and completion are advisory; they never block verification.
- After user feedback, revise the existing Change while it is active. After it is merged, create a new Change for follow-up work. Requirements can change at any time; no stage reopening is needed.
- Use \`umbraloom change evidence\` for optional verification evidence before verification when useful.
- \`umbraloom delivery archive\` is the terminal completion action. It requires every Change merged and no open tasks; an optional completion note is allowed. Stale specs do not block archive.
- Read stage templates and Change state through the CLI, not by writing Core files.`,
  },
  {
    name: 'umbraloom-sync',
    description:
      'Use when synchronizing a local Umbraloom Core replica with a team Core, refreshing from the remote, or merging sync conflicts.',
    instructions: `# Core synchronization

The local Core can be a replica of a team Core. Run sync only when the user asks to refresh, push, or synchronize.

- Create a local replica with \`umbraloom core clone <remote>\`; the replica keeps the team Core ID.
- \`umbraloom core sync\` performs a whole-Core bidirectional sync.
- \`umbraloom core sync --pull\` refreshes from the remote without pushing local changes.
- \`umbraloom core sync --push\` pushes local changes without refreshing from the remote.
- \`umbraloom core sync --status\` shows the remote origin and any pending conflict workspace.
- Sync compares files against the last synced base and can report conflicts. It does not automatically merge conflicts.

## Resolving conflicts

1. Run \`umbraloom core sync --status\` and use the reported workspace path.
2. The workspace contains a \`manifest.yaml\` and one file per conflict at the same relative Core path. Conflict files use \`<<<<<<< local\` and \`>>>>>>> remote\` markers. The manifest records whether local and remote had the file.
3. Merge each conflict file to its final content and remove every conflict marker. Delete a conflict file to resolve it as a deletion.
4. Do not edit files in the local Core directly. The conflict workspace is the only writable merge surface.
5. After all conflict files are resolved, run \`umbraloom core sync --continue\` when the user asks to complete the sync. If it reports that the local or remote Core changed, run \`umbraloom core sync --abort\` and start again.

Capability skills, host state, delivery selection, and drafts stay local. They are not part of Core synchronization. Remote access uses the configured folder or Git transport; no Umbraloom MCP server is involved.`,
  },
];
