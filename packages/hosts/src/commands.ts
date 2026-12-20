/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

export interface HostCommandDefinition {
  readonly id: string;
  readonly description: string;
  readonly argumentHint: string | null;
  readonly instructions: string;
}

const HOST_GUIDANCE =
  'This host is integrated with Umbraloom. Before any Umbraloom action, run `umbraloom status` and verify the current Core, project, Git branch, and branch-bound Delivery. If no project is attached, follow the setup workflow instead of assuming this directory is managed. If no Delivery is bound to the current branch, stop and ask the user which Delivery to use; bind it with `umbraloom delivery use <delivery-id>`. Do not reuse a Delivery from another branch or an earlier conversation. Read the latest business logic with `umbraloom business show` before planning or implementing. Use the `umbraloom-guide` skill as the entry point when the user asks how to use Umbraloom or starts delivery work. Use the `umbraloom` CLI and the installed capability skills (`umbraloom-guide`, `umbraloom-preflight`, `umbraloom-core-access`, `umbraloom-memory`, `umbraloom-delivery`, `umbraloom-sync`) when relevant; the Core is the source of truth and must not be edited directly. Use the Agent’s own tools, MCP servers, CLI commands, and skills to read remote sources, inspect files, edit code, and run tests. Respect verification; there is no approval step. Stage templates are guidance only: there are no stage gates, active-stage rules, or stage advancement. Requirements and specifications can be revised at any time through Changes. Specifications record their basis; after changes, inspect `umbraloom spec stale` and `umbraloom spec impact` and update affected specifications through Changes. Plans are living checklists: revise tasks and specification targets when the user gives feedback, and do not treat plan completeness as a hard gate.';

export const HOST_COMMANDS: readonly HostCommandDefinition[] = [
  {
    id: 'setup',
    description: 'Set up a Core and attach the current project for Umbraloom.',
    argumentHint: null,
    instructions: `Use this workflow in a repository that may not be attached to a Core yet.

1. Run \`umbraloom status\` to inspect the current Core and project. If no Core exists yet, continue with Core setup.
2. Ask the user whether to create a personal Core, create a team Core, or join an existing Core. Do not create or join a Core without explicit confirmation.
3. Run the chosen command:
   - Personal Core: \`umbraloom init -p\`
   - Team Core: \`umbraloom init -t --location <path>\`
   - Existing Core: \`umbraloom core join <path>\`
   If more than one Core is registered, ask which one to use and set it with \`umbraloom core use <core>\`.
4. If the current directory is not attached to a project, run \`umbraloom project add\`.
5. Run \`umbraloom business show\`. If the current project is not initialized in the latest business logic, analyze the complete project codebase, specs, and documentation and create a baseline delta. Save it as \`.umbraloom/drafts/business-baseline.yaml\` and run \`umbraloom business apply --file <path>\`. Use \`baseVersion: null\` when no business logic exists, or the current version otherwise; set \`source: initialization\`, \`deliveryId: null\`, \`projectIds: [<project-id>]\`, and add each discovered rule with a stable ID in \`operations\`. Follow the business logic format documented in \`docs/business-logic.md\`. Do not invent rules unsupported by the project.
6. If the user wants a Delivery, list existing deliveries and ask which one to use or whether to create one. Creation and selection are explicit; run \`umbraloom delivery use <delivery-id>\` only after the user chooses a Delivery for the current branch.
7. Run \`umbraloom status\` again and summarize the Core, project, branch, business logic version, and bound Delivery. Do not continue with delivery work until the context is clear.`,
  },
  {
    id: 'status',
    description:
      'Inspect the current Umbraloom Core, delivery, stage template, specs, and open work.',
    argumentHint: null,
    instructions: `${HOST_GUIDANCE}

Inspect the current Umbraloom context for this project.

Run:
- \`umbraloom status\`
- \`umbraloom stage list\`
- \`umbraloom spec list\`
- \`umbraloom spec stale\`
- \`umbraloom change list\`
- \`umbraloom source list\`
- \`umbraloom task list\`

For active changes, run \`umbraloom change show <change-id>\` to inspect the task plan and its non-blocking warnings.

Summarize the Core, project, current branch, bound Delivery, stage template, specifications (including stale specifications), sources, changes, and open tasks. State clearly if no Delivery is bound to the current branch. Do not modify any records.`,
  },
  {
    id: 'recall',
    description: 'Search archived requirement memory, specifications, sources, and knowledge.',
    argumentHint: '[query]',
    instructions: `${HOST_GUIDANCE}

Recall relevant requirement memory for the current project.

1. Use the user's query or ask for the keywords that should drive the search.
2. Run \`umbraloom recall <query>\` (add \`--all\` to include active deliveries, or \`--candidates\` to include candidate knowledge).
3. Inspect relevant hits with \`umbraloom spec show <spec-id>\`, \`umbraloom knowledge show <knowledge-id>\`, and \`umbraloom source show <source-id>\` as needed.
4. Summarize the relevant archived deliveries, specifications, sources, and knowledge with their IDs. State clearly when nothing relevant was found. Do not modify records.`,
  },
  {
    id: 'propose',
    description: 'Draft a change proposal for the branch-bound delivery and record it as proposed.',
    argumentHint: '[request]',
    instructions: `${HOST_GUIDANCE}

Draft a new change proposal for the branch-bound delivery.

1. If no Delivery is bound to the current branch, stop and ask the user which Delivery to use, then run \`umbraloom delivery use <delivery-id>\`. Read the current context with \`umbraloom status\`, \`umbraloom stage list\`, \`umbraloom source list\`, \`umbraloom spec list\`, and \`umbraloom spec stale\`. Open relevant specs with \`umbraloom spec show <spec-id>\`; use \`umbraloom stage show <stage-id>\` only as a guide to the kinds of specifications normally produced. Run \`umbraloom recall <request>\` to check prior memory and use relevant archived specs, sources, and confirmed knowledge.
2. Stage templates are guidance only. Target any specification kinds the request needs; do not advance, reopen, or lock stages. A requirement change can be proposed at any time, including while implementation is in progress.
3. Use the host's existing tools, MCP servers, CLI commands, and skills to inspect linked sources when needed. Do not invent source content that the host could not retrieve.
4. Turn the user's request into a change file that follows the Change file format in the Umbraloom documentation. Include \`basis\` references on targets to the Core sources, knowledge, evidence, or upstream specifications that the new content derives from. Use complete replacement content for \`update\` targets and include \`baseVersion\`. Include an initial task plan when the implementation is clear; each task should reference the spec IDs it implements. The plan can be revised later.
5. Save the draft as \`.umbraloom/drafts/<name>.yaml\` in the project.
6. Create it with \`umbraloom change create --file <path>\`.
7. Report the new change ID and summarize its targets and plan. Do not apply or verify it.`,
  },
  {
    id: 'apply',
    description: 'Start implementation for a proposed change and record it as applied.',
    argumentHint: '[change-id]',
    instructions: `${HOST_GUIDANCE}

Start implementation for a proposed change.

1. Identify the proposed change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which proposed change to apply.
2. Inspect it with \`umbraloom change show <change-id>\`. Stop if its status is not \`proposed\`.
3. Run \`umbraloom change apply <change-id>\` to accept the proposal and mark it applied.
4. After applying, derive or refine the implementation task plan from the change's target specs and related Core context. Each task should reference the spec IDs it implements. Save a revision file and run \`umbraloom change revise <change-id> --file <path>\` when the plan is created or changed. Plan completeness is advisory; do not block work on full target coverage.
5. Carry out the implementation described by its targets and tasks using the host's own tools and skills, following project conventions. Build structural frameworks and interfaces before filling behavior when that helps the work, but framework-first is guidance rather than a gate.
6. Report what changed and the applied status. Do not run verification or merge the change automatically.`,
  },
  {
    id: 'revise',
    description: 'Revise an active change plan or specification targets from user feedback.',
    argumentHint: '[feedback]',
    instructions: `${HOST_GUIDANCE}

Revise an active change from user feedback.

1. Identify the active (non-merged) change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which change to revise. If the feedback concerns a merged change, use the normal proposal flow to create a new change instead.
2. Read the current plan with \`umbraloom change show <change-id>\` and the relevant specifications with \`umbraloom spec show <spec-id>\`. Treat plan warnings as feedback, not as a hard gate.
3. If the goal or scope fundamentally changed, propose a new change. For the same work with a better plan, revise the existing change. Changes can be made at any time; there is no stage to reopen.
4. Prepare a revision file with only the fields that change: \`title\`, \`description\`, \`targets\`, or \`tasks\`. Targets and tasks are replaced as complete lists. Each task should reference the spec IDs it implements. Keep existing task status and evidence unless the revision changes them. Update target \`basis\` references when the requirements or upstream specifications change.
5. Summarize the concrete revision and ask the user to confirm it. Then save the revision as \`.umbraloom/drafts/<name>.revise.yaml\` and run \`umbraloom change revise <change-id> --file <path>\`.
6. If implementation has already started, continue or adjust only the work affected by the revision. Do not verify or merge automatically.`,
  },
  {
    id: 'verify',
    description: 'Verify an applied change and merge its targets into the current specs.',
    argumentHint: '[change-id]',
    instructions: `${HOST_GUIDANCE}

Verify an applied change.

1. Identify the applied change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which applied change to verify.
2. Inspect it with \`umbraloom change show <change-id>\`. Stop if its status is not \`applied\`. Report any plan warnings (missing task coverage or unfinished tasks); they are advisory and do not block verification. If the warnings are material, ask whether the user wants to revise before verifying.
3. Check the Core for test analysis or test cases using \`umbraloom spec list --kind test-analysis --delivery <delivery-id>\` and \`umbraloom spec list --kind test-case --delivery <delivery-id>\`. Use them when present, but they are guidance rather than a gate: do not stop verification solely because they are missing.
4. Run the project's verification commands and checks when safe, using the host's own toolchain and any relevant test specifications.
5. Optionally record evidence with \`umbraloom change evidence <change-id> --summary <text> --command <command> --url <url>\`. Evidence is optional and never blocks verification.
6. When verification passes, run \`umbraloom change verify <change-id>\`. This marks the change verified and merges its targets into the current specs. If the merge fails, report the blocker and stop.
7. Run \`umbraloom spec stale --delivery <delivery-id>\` and, for the changed specs, \`umbraloom spec impact <spec-id>\`. Report affected downstream specifications and propose follow-up changes; stale specifications are advisory and do not block verification or archive.
8. Report the merged status. Do not archive the delivery automatically.`,
  },
  {
    id: 'archive',
    description:
      'Archive a completed delivery and preserve it as a completed requirement in the Core.',
    argumentHint: '[delivery-id]',
    instructions: `${HOST_GUIDANCE}

Archive a completed delivery.

1. Identify the delivery. If the user did not provide a delivery ID, run \`umbraloom delivery list\` and ask which completed delivery to archive.
2. Inspect it with \`umbraloom status\`, \`umbraloom spec stale --delivery <delivery-id>\`, \`umbraloom change list --delivery <delivery-id>\`, and \`umbraloom task list --delivery <delivery-id>\`. Explain that archiving requires every change to be merged and no open tasks. Stale specifications are advisory and do not block archive. Ask for explicit confirmation.
3. After confirmation, update business logic from this delivery. Run \`umbraloom business show --all\` to read the current version and overall rules. Analyze the delivery's final specifications, code changes, tests, and evidence, then write a delta file under \`.umbraloom/drafts/business-<delivery-id>.yaml\`. Set \`baseVersion\` to the current version (or \`null\` when none exists), \`source: delivery\`, \`deliveryId\`, \`projectIds\`, and \`operations\` using add, update, or remove with stable rule IDs. Follow \`docs/business-logic.md\`. Apply it with \`umbraloom business apply --file <path>\`. If the base version conflicts, stop, re-read business logic, and regenerate the delta.
4. Run \`umbraloom delivery archive <delivery-id> --note <summary>\` when the user provides a completion summary; omit \`--note\` otherwise.
5. Report the archived delivery, the new business logic version, and the preserved Core records. Do not delete Core data.`,
  },
  {
    id: 'stage',
    description: 'Inspect the delivery stage template and its recommended specification kinds.',
    argumentHint: null,
    instructions: `${HOST_GUIDANCE}

Inspect the delivery stage template.

Run:
- \`umbraloom stage list\`
- \`umbraloom stage show\` (or \`umbraloom stage show <stage-id>\` for a specific stage)
- \`umbraloom stage plan show\` when the user asks about the stage definitions

If the user explicitly wants a custom stage template, create a plan file and use \`umbraloom stage plan set <delivery-id> --file <path>\` after confirmation. A stage plan may be changed at any time for an active delivery.

Summarize the recommended specification kinds and matching specifications. Explain that stages are templates only: there is no active stage, completion gate, or stage progression. Do not try to advance or reopen a stage.`,
  },
];
