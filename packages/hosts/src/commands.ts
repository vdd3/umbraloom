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

const PROJECT_GUIDANCE =
  'This project is managed by Umbraloom. Use the `umbraloom` CLI and the installed Umbraloom capability skills (`umbraloom-core-access`, `umbraloom-memory`, `umbraloom-delivery`, `umbraloom-sync`) when relevant; the Core is the source of truth and must not be edited directly. If relevant semantic skills are available in this host, read and follow them before acting. Use the host agent’s own tools, MCP servers, CLI commands, and skills to read remote sources, inspect files, edit code, and run tests. Respect verification and stage gates; there is no approval step. Plans are living checklists: revise tasks and specification targets when the user gives feedback, and do not treat plan completeness as a hard gate. Stage progression and re-entry are explicit user actions; do not advance or reopen a stage unless the user asks.';

export const HOST_COMMANDS: readonly HostCommandDefinition[] = [
  {
    id: 'status',
    description: 'Inspect the current Umbraloom Core, delivery, stage, specs, sources, and tasks.',
    argumentHint: null,
    instructions: `${PROJECT_GUIDANCE}

Inspect the current Umbraloom context for this project.

Run:
- \`umbraloom status\`
- \`umbraloom stage list\`
- \`umbraloom spec list\`
- \`umbraloom change list\`
- \`umbraloom source list\`
- \`umbraloom task list\`

For active changes, run \`umbraloom change show <change-id>\` to inspect the task plan and its non-blocking warnings.

Summarize the Core, project, selected delivery, current stage, specs, sources, changes, and open tasks. State clearly if no delivery is selected. Do not modify any records.`,
  },
  {
    id: 'recall',
    description: 'Search archived requirement memory, specifications, sources, and knowledge.',
    argumentHint: '[query]',
    instructions: `${PROJECT_GUIDANCE}

Recall relevant requirement memory for the current project.

1. Use the user's query or ask for the keywords that should drive the search.
2. Run \`umbraloom recall <query>\` (add \`--all\` to include active deliveries, or \`--candidates\` to include candidate knowledge).
3. Inspect relevant hits with \`umbraloom spec show <spec-id>\`, \`umbraloom knowledge show <knowledge-id>\`, and \`umbraloom source show <source-id>\` as needed.
4. Summarize the relevant archived deliveries, specifications, sources, and knowledge with their IDs. State clearly when nothing relevant was found. Do not modify records.`,
  },
  {
    id: 'propose',
    description: 'Draft a change proposal for the selected delivery and record it as proposed.',
    argumentHint: '[request]',
    instructions: `${PROJECT_GUIDANCE}

Draft a new change proposal for the selected delivery.

1. If no delivery is selected, stop and ask the user to select one. Read the current context with \`umbraloom status\`, \`umbraloom stage list\`, \`umbraloom source list\`, and \`umbraloom spec list\`; open the current stage gate with \`umbraloom stage show\`, then open relevant specs with \`umbraloom spec show <spec-id>\`. Run \`umbraloom recall <request>\` to check prior memory and use relevant archived specs, sources, and confirmed knowledge.
2. Use the current stage's required \`specKinds\` and \`specKindMode\` for new stage specs. If the user is deliberately supplementing another stage, target that stage's spec kinds; do not move or reopen the stage workflow automatically.
3. Use the host's existing tools, MCP servers, CLI commands, and skills to inspect linked sources when needed. Do not invent source content that the host could not retrieve.
4. Turn the user's request into a change file that follows the Change file format in the Umbraloom documentation. Use complete replacement content for \`update\` targets and include \`baseVersion\`. Include an initial task plan when the implementation is clear; each task should reference the spec IDs it implements. The plan can be revised later.
5. Save the draft as \`.umbraloom/drafts/<name>.yaml\` in the project.
6. Create it with \`umbraloom change create --file <path>\`.
7. Report the new change ID and summarize its targets and plan. Do not apply or verify it.`,
  },
  {
    id: 'apply',
    description: 'Start implementation for a proposed change and record it as applied.',
    argumentHint: '[change-id]',
    instructions: `${PROJECT_GUIDANCE}

Start implementation for a proposed change.

1. Identify the proposed change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which proposed change to apply.
2. Inspect it with \`umbraloom change show <change-id>\`. Stop if its status is not \`proposed\`.
3. Run \`umbraloom change apply <change-id>\` to accept the proposal and mark it applied.
4. After applying, derive or refine the implementation task plan from the change's target specs and the current stage specs. Each task should reference the spec IDs it implements. Save a revision file and run \`umbraloom change revise <change-id> --file <path>\` when the plan is created or changed. Plan completeness is advisory; do not block work on full target coverage.
5. Carry out the implementation described by its targets and tasks using the host's own tools and skills, following project conventions and the current stage instructions. Build the framework and interfaces first when working in the framework stage; fill content in the fill stage.
6. Report what changed and the applied status. Do not run verification or merge the change automatically.`,
  },
  {
    id: 'revise',
    description: 'Revise an active change plan or specification targets from user feedback.',
    argumentHint: '[feedback]',
    instructions: `${PROJECT_GUIDANCE}

Revise an active change from user feedback.

1. Identify the active (non-merged) change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which change to revise. If the feedback concerns a merged change, use the normal proposal flow to create a new change instead.
2. Read the current plan with \`umbraloom change show <change-id>\` and the relevant specifications with \`umbraloom spec show <spec-id>\`. Treat plan warnings as feedback, not as a hard gate.
3. If the goal or scope fundamentally changed, propose a new change. For the same work with a better plan, revise the existing change.
4. Prepare a revision file with only the fields that change: \`title\`, \`description\`, \`targets\`, or \`tasks\`. Targets and tasks are replaced as complete lists. Each task should reference the spec IDs it implements. Keep existing task status and evidence unless the revision changes them.
5. Summarize the concrete revision and ask the user to confirm it. Then save the revision as \`.umbraloom/drafts/<name>.revise.yaml\` and run \`umbraloom change revise <change-id> --file <path>\`.
6. If implementation has already started, continue or adjust only the work affected by the revision. Do not verify or merge automatically.`,
  },
  {
    id: 'verify',
    description: 'Verify an applied change and merge its targets into the current specs.',
    argumentHint: '[change-id]',
    instructions: `${PROJECT_GUIDANCE}

Verify an applied change.

1. Identify the applied change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which applied change to verify.
2. Inspect it with \`umbraloom change show <change-id>\`. Stop if its status is not \`applied\`. Report any plan warnings (missing task coverage or unfinished tasks); they are advisory and do not block verification. If the warnings are material, ask whether the user wants to revise before verifying.
3. Check the Core for test analysis or test cases for this delivery using \`umbraloom spec list --kind test-analysis --delivery <delivery-id>\` and \`umbraloom spec list --kind test-case --delivery <delivery-id>\`. If neither exists, stop and generate a test-analysis proposal from the requirements or system-analysis specs using the host's tools; the user must apply that proposal before verification can proceed.
4. Run the project's verification commands and checks when safe, following the test analysis or cases. Use the host's own toolchain.
5. Optionally record evidence with \`umbraloom change evidence <change-id> --summary <text> --command <command> --url <url>\`. Evidence is optional and never blocks verification.
6. When verification passes, run \`umbraloom change verify <change-id>\`. This marks the change verified and merges its targets into the current specs. If the merge fails, report the blocker and stop.
7. Report the merged status. Do not archive the delivery automatically.`,
  },
  {
    id: 'archive',
    description:
      'Archive a completed delivery and preserve it as a completed requirement in the Core.',
    argumentHint: '[delivery-id]',
    instructions: `${PROJECT_GUIDANCE}

Archive a completed delivery.

1. Identify the delivery. If the user did not provide a delivery ID, run \`umbraloom delivery list\` and ask which completed delivery to archive.
2. Inspect it with \`umbraloom status\`, \`umbraloom stage list\`, \`umbraloom change list\`, and \`umbraloom task list\`. Explain that archiving requires every stage to be done, every change to be merged, and no open tasks. Ask for explicit confirmation.
3. After confirmation, run \`umbraloom delivery archive <delivery-id> --note <summary>\` when the user provides a completion summary; omit \`--note\` otherwise.
4. Report the archived delivery and the preserved Core records. Do not delete Core data.`,
  },
  {
    id: 'stage',
    description: 'Inspect the current delivery stage and its gate readiness.',
    argumentHint: null,
    instructions: `${PROJECT_GUIDANCE}

Inspect the current stage workflow.

Run:
- \`umbraloom stage list\`
- \`umbraloom stage show\` (or \`umbraloom stage show <stage-id>\` for a specific stage)
- \`umbraloom stage plan show\` when the user asks about the stage definitions

If the user explicitly wants a custom stage plan and no stage is done yet, create a plan file and use \`umbraloom stage plan set <delivery-id> --file <path>\` after confirmation. Never replace a stage plan after a stage is done.

Summarize the current stage, completed stages, required spec kinds, and gate readiness. Explain any blockers: missing stage specs, open changes, or earlier stages that are not done. Do not advance or reopen a stage.`,
  },
  {
    id: 'advance',
    description: 'Advance the current stage after its gate becomes ready.',
    argumentHint: null,
    instructions: `${PROJECT_GUIDANCE}

Advance the current stage.

1. Run \`umbraloom stage list\` and \`umbraloom stage show\` to inspect the current stage and its gate.
2. If the gate is blocked, report the blockers and stop. Do not bypass the gate or edit the Core directly.
3. If the gate is ready, run \`umbraloom stage next\`.
4. Report the completed stage and the new current stage. Do not continue to later stages automatically.`,
  },
  {
    id: 'reopen',
    description: 'Re-enter a stage so it and later stages can be revised.',
    argumentHint: '[stage-id]',
    instructions: `${PROJECT_GUIDANCE}

Re-enter a completed stage for supplementary work.

1. Identify the target stage. If the user did not provide a stage ID, run \`umbraloom stage list\` and ask which completed stage to reopen.
2. Explain that reopening a stage clears completion for that stage and all later stages; those later gates must be completed again. Ask for explicit confirmation.
3. After confirmation, run \`umbraloom stage reopen <stage-id>\`.
4. Report the reopened stage and the reset stages. Record new information as a Change through the normal lifecycle; do not advance the stage automatically.`,
  },
];
