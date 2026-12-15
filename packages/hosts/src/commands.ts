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
  'This project is managed by Umbraloom. Use the `umbraloom` CLI; the Core is the source of truth and must not be edited directly. If relevant semantic skills are available in this host, read and follow them before acting. Respect the lifecycle and approval gates in these instructions. Stage progression and re-entry are explicit user actions; do not advance or reopen a stage unless the user asks.';

export const HOST_COMMANDS: readonly HostCommandDefinition[] = [
  {
    id: 'status',
    description: 'Inspect the current Umbraloom Core, delivery, stage, specs, and changes.',
    argumentHint: null,
    instructions: `${PROJECT_GUIDANCE}

Inspect the current Umbraloom context for this project.

Run:
- \`umbraloom status\`
- \`umbraloom stage list\`
- \`umbraloom spec list\`
- \`umbraloom change list\`

Summarize the Core, project, selected delivery, current stage, specs, and changes. State clearly if no delivery is selected. Do not modify any records.`,
  },
  {
    id: 'propose',
    description: 'Draft a change proposal for the selected delivery and record it as proposed.',
    argumentHint: '[request]',
    instructions: `${PROJECT_GUIDANCE}

Draft a new change proposal for the selected delivery.

1. If no delivery is selected, stop and ask the user to select one. Read the current context with \`umbraloom status\`, \`umbraloom stage list\`, and \`umbraloom spec list\`; open the current stage gate with \`umbraloom stage show\`, then open relevant specs with \`umbraloom spec show <spec-id>\`.
2. Use the current stage's \`specKind\` for new stage specs. If the user is deliberately supplementing another stage, target that stage's \`specKind\`; do not move or reopen the stage workflow automatically.
3. Turn the user's request into a change file that follows the Change file format in the Umbraloom documentation. Use complete replacement content for \`update\` targets and include \`baseVersion\`.
4. Save the draft as \`.umbraloom/drafts/<name>.yaml\` in the project.
5. Create it with \`umbraloom change create --file <path>\`.
6. Report the new change ID and summarize its targets. Do not approve, apply, verify, or archive it.`,
  },
  {
    id: 'approve',
    description: "Review a proposed change and record the user's approval.",
    argumentHint: '[change-id]',
    instructions: `${PROJECT_GUIDANCE}

Review and approve a proposed change.

1. Identify the change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which proposed change to approve.
2. Show the change with \`umbraloom change show <change-id>\` and summarize its normative targets.
3. Request explicit user confirmation before approving. Do not treat this command invocation alone as approval.
4. After confirmation, run \`umbraloom change approve <change-id>\`; pass \`--by <approver>\` when the user supplied an approver name.
5. Report the approved change status.`,
  },
  {
    id: 'apply',
    description: 'Apply an approved change and record it as applied.',
    argumentHint: '[change-id]',
    instructions: `${PROJECT_GUIDANCE}

Apply an approved change.

1. Identify the approved change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which approved change to apply.
2. Inspect it with \`umbraloom change show <change-id>\`. Stop if its status is not \`approved\`.
3. Carry out the implementation work described by its targets and tasks, following project conventions and any stage instructions available in this project.
4. When the implementation work is complete, run \`umbraloom change apply <change-id>\`.
5. Report what changed and the new status. Do not verify or archive the change.`,
  },
  {
    id: 'verify',
    description: 'Verify an applied change and record the result.',
    argumentHint: '[change-id]',
    instructions: `${PROJECT_GUIDANCE}

Verify an applied change.

1. Identify the applied change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which applied change to verify.
2. Inspect it with \`umbraloom change show <change-id>\`. Stop if its status is not \`applied\`.
3. Check the relevant verification evidence and run the project's verification commands when safe.
4. When verification passes, run \`umbraloom change verify <change-id>\`.
5. Report the verification result and the new status. Do not archive the change.`,
  },
  {
    id: 'archive',
    description: 'Archive a verified change and merge its spec targets into the current specs.',
    argumentHint: '[change-id]',
    instructions: `${PROJECT_GUIDANCE}

Archive a verified change.

1. Identify the verified change. If the user did not provide a change ID, run \`umbraloom change list\` and ask which verified change to archive.
2. Inspect it with \`umbraloom change show <change-id>\`. Stop if its status is not \`verified\`.
3. Run \`umbraloom change archive <change-id>\` to merge its targets into versioned specs.
4. Report the archived change and the resulting spec versions.`,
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

Summarize the current stage, completed stages, and gate readiness. Explain any blockers: missing stage specs, open changes, or earlier stages that are not done. Do not advance or reopen a stage.`,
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
