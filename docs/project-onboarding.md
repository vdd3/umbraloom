# Project Onboarding and Delivery Archive

A Delivery can gain projects while it is active. A new project must understand the work that is already in flight and produce its own missing specifications through proposals. The Core represents that work as onboarding tasks; the host agent generates the semantic proposals, and the user applies them.

## Adding a project

```bash
umbraloom delivery add-project order-refunds analytics
```

The project must already be registered in the Core. Adding it does three things:

1. Records the project on the active delivery and emits `delivery.project-added`.
2. Reads the delivery's current stage plan and identifies stages already reached.
3. Creates project-scoped onboarding tasks for required specification kinds that the project does not have yet.

The delivery's main stage position is not reset. The project gets its own backfill work, while the delivery's stages continue to represent the shared requirement.

## Task generation

For each stage from the beginning through the active stage, the Core checks the project's project-scoped specs:

- with `specKindMode: all`, one task is created for every missing required kind;
- with `specKindMode: any`, one task is created when none of the candidate kinds exist for the project.

Each task records:

- `deliveryId`, `projectId`, and the target `stageId`;
- `specKinds` and `specKindMode`;
- `kind: project-onboarding`;
- an `open` status, title, and description.

Delivery-scoped specs do not satisfy project onboarding by themselves. They provide shared context, but the new project still needs the tasks that cover its own project-scoped specifications. A project added at the framework stage therefore needs tasks for the earlier requirements and system-analysis stages as well as the framework stage.

The Core emits `delivery.project-onboarded` with the project, the current stage, and the generated task IDs. Task creation emits `task.created`.

## Host workflow

Onboarding tasks are prompts for the host agent, not generated specifications:

1. The host reads `umbraloom_context` through MCP or runs `umbraloom task list`, `umbraloom source list`, and `umbraloom spec list`.
2. It uses the existing sources and specs to understand the new project and drafts a proposal for the missing specification.
3. The user applies the proposal.
4. The host implements or records the required result using its own tools.
5. The user verifies the change. `umbraloom change verify` merges the proposal into the spec.
6. The host completes the corresponding task.

No proposal is applied automatically. The user remains the trigger for `change apply` and `change verify`.

## Task commands

```bash
umbraloom task list
umbraloom task list --status open
umbraloom task list --project analytics
umbraloom task show <task-id>
umbraloom task complete <task-id>
umbraloom task cancel <task-id>
```

Tasks are stored at `tasks/<task-id>/task.yaml`. They are separate from the live `tasks` plan inside a Change. Change tasks describe implementation work for that change and can be revised from user feedback; Core tasks describe delivery work that can be tracked independently of a proposal.

## Delivery archive

`umbraloom delivery archive` is the terminal action for a completed requirement. It succeeds only when:

- every stage in the delivery's workflow is done;
- every change in the delivery is merged;
- no onboarding tasks are open.

After archiving:

- the delivery status becomes `archived`;
- all sources, snapshots, specs, changes, events, traces, and tasks remain in the Core;
- active delivery selections for that delivery are cleared;
- new changes, sources, and projects cannot be added to that delivery.

The archived delivery is the Core's record of a completed requirement. It must remain readable and traceable.

```bash
umbraloom status
umbraloom stage list
umbraloom change list
umbraloom task list
umbraloom delivery archive order-refunds -n "Refund requirement completed."
```

The optional `--note` is stored as `archiveNote` and is a completion summary, not an approval or sign-off record. A partial delivery is not a valid archive. If the archive command returns `DELIVERY_INCOMPLETE`, the hint lists the unfinished stages, unmerged changes, or open tasks to resolve first.
