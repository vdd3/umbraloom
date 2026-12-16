# Deliveries, Specs, and Changes

The delivery kernel stores deliveries, versioned specifications, change proposals, tasks, events, knowledge candidates, trace links, and local delivery selection. It does not call a model. Hosts, stages, and sources use these deterministic primitives.

Install the CLI with `npm install -g @umbraloom/cli`; from a built checkout, use `node packages/cli/dist/index.js` in place of `umbraloom` in the examples below.

Unless a command says otherwise, delivery, change, spec, stage, source, and task commands operate on the Core resolved from the current project pointer, or on the default Core when run outside a project.

## Core layout

A Core stores delivery data alongside project records:

```text
<core>/
  core.yaml
  projects/
    <project-id>/project.yaml
  deliveries/
    <delivery-id>/
      delivery.yaml
      workflow.yaml
  sources/
    <source-id>/
      source.yaml
      v0001.yaml
  specs/
    <spec-id>/
      meta.yaml
      v0001.yaml
      v0002.yaml
  changes/
    <change-id>/change.yaml
  tasks/
    <task-id>/task.yaml
  events/event-log.jsonl
  traces/links.jsonl
  knowledge/
    <entry-id>.yaml
  .locks/
```

Specs, changes, sources, and tasks are Core-level records whose scope decides which delivery or project they belong to. A delivery's `workflow.yaml` is created when its stage workflow first changes. See [Stage Workflow](stage-workflow.md), [Sources and MCP](sources-and-mcp.md), and [Project Onboarding and Delivery Archive](project-onboarding.md).

## Deliveries

A delivery is created for one or more projects registered in the Core:

```yaml
schemaVersion: 1
id: order-refunds
name: Order refunds
projectIds:
  - backend
  - frontend
status: active
createdAt: '2026-03-01T10:00:00.000Z'
updatedAt: '2026-03-01T10:00:00.000Z'
moduleVersions: {}
```

- Status is `active` or `archived`.
- Projects can be added to an active delivery after creation; see [Project Onboarding and Delivery Archive](project-onboarding.md).
- `moduleVersions` pins installed module versions for this delivery; see [Modules, Capabilities, and Version Pinning](modules.md).
- A delivery name or explicit ID produces a lowercase slug. Derived ID collisions get a numeric suffix; explicit ID collisions are errors.
- The Core stores project IDs, not local checkout paths.

Commands:

```bash
umbraloom delivery create "Order refunds" --projects backend,frontend
umbraloom delivery create "Backend only"        # current project only
umbraloom delivery list                         # current project's active deliveries
umbraloom delivery list --all                   # include archived
umbraloom delivery list --project backend       # explicit project filter
umbraloom delivery show order-refunds           # details and pinned modules
umbraloom delivery add-project order-refunds analytics
umbraloom delivery archive order-refunds
```

When run inside a project, `delivery create` includes that project unless `--projects` is given. The new delivery is selected for the current context if the current project is part of it.

`delivery archive` is the terminal completion action for a requirement. It requires all stages to be done, every change to be merged, and no open tasks. The delivery stays in the Core with all of its sources, snapshots, specs, changes, events, traces, and tasks preserved.

## Specs and requirements

A spec is a versioned document identified by a slug ID:

- `title`, `kind`, and `scope`;
- `scope` is either a delivery (`type: delivery`, `deliveryId`) or a project (`type: project`, `projectId`);
- `kind` is a free-form string; common kinds include `requirement`, `system-analysis`, `framework`, `implementation`, `test-analysis`, and `test-case`;
- every accepted version is stored as a complete snapshot under `specs/<id>/vNNNN.yaml`;
- `meta.yaml` records the current version and scope.

Requirements are spec items with `kind: requirement`. Product requirements, system analysis, and test analysis are all ordinary specs under the same versioning and change rules. Stage plans declare which spec kinds each stage requires; see [Stage Workflow](stage-workflow.md).

Specs are not created with a standalone command. A spec is created by merging a change whose target has `action: add`, and it changes through `action: update` targets. Commands:

```bash
umbraloom spec list
umbraloom spec list --kind requirement
umbraloom spec list --project backend
umbraloom spec show req-refunds
umbraloom spec show req-refunds --version 1
```

## Changes

A change belongs to one delivery and moves through:

```text
proposed → applied → verified → merged
```

- `proposed`: the host or user created a change proposal.
- `applied`: the user accepted the proposal and implementation started.
- `verified`: the implementation was checked. Verification is normally followed immediately by merging.
- `merged`: the spec targets were applied to the current specs. `merged` is the terminal state.

There is no separate approval step. The user controls when a proposal moves to `applied`; the host agent then carries out implementation with its own tools. The Core records timestamps, events, and traces for every transition.

Commands:

```bash
umbraloom change list
umbraloom change show add-refund-days
umbraloom change create --file change.yaml
umbraloom change apply add-refund-days
umbraloom change verify add-refund-days
```

`change verify` marks an applied change as verified and then merges its targets into current specs in the same operation. A successful verification therefore ends with status `merged` and emits both `change.verified` and `change.merged`. If merging fails because an update target's `baseVersion` is stale, the change remains `verified`, the specs are untouched, and verification can be retried after the change is updated.

A change can cover shared delivery specs and specs of multiple projects. Update targets include `baseVersion` and are checked when the change is created and again when it is merged. Add and update IDs must be unique. A change target or task cannot reference a project outside its delivery.

```yaml
title: Add refund days
description: Customers should have 30 days to request a refund.
targets:
  - action: add
    specId: req-refunds
    title: Refund requirements
    kind: requirement
    scope:
      type: delivery
      deliveryId: order-refunds
    content: Customers can request a refund within 30 days.
  - action: update
    specId: req-refund-window
    baseVersion: 1
    content: Refund window is 30 calendar days.
```

### Embedded change tasks

A change may include `tasks` with `projectId`, `status` (`todo`, `doing`, `done`), `specIds`, and `evidence`. They are stored with the change and displayed by `change show`. They are useful planning notes; project onboarding tasks are separate records managed by `task`.

There is no standalone command for editing embedded change tasks yet.

## Project onboarding tasks

Adding a project to an active delivery creates project-scoped onboarding tasks for required specs in the stages already reached. Tasks live under `tasks/<task-id>/task.yaml` and are managed with:

```bash
umbraloom task list
umbraloom task list --status open
umbraloom task show <task-id>
umbraloom task complete <task-id>
umbraloom task cancel <task-id>
```

The host agent uses the Core sources and specs to create proposals for those tasks; it does not apply them automatically. See [Project Onboarding and Delivery Archive](project-onboarding.md).

## Events, traces, and knowledge

- `events/event-log.jsonl` is an append-only log. Events carry an ID, type, time, optional actor/delivery/change IDs, and a payload. The engine exposes filtering by delivery, change, and type.
- `traces/links.jsonl` is an append-only link log. Merging adds `change → spec` (`changes`), `change → delivery` (`belongs-to`), and `spec → project/delivery` (`scoped-to`) links. Sources also add `source → project/delivery` links.
- `knowledge/<entry-id>.yaml` stores candidate, confirmed, and superseded entries with source event IDs. The engine exposes add/get/list with status and delivery filters. A dedicated knowledge CLI is deferred.

These records are queryable through the engine API. `change show` also prints the event timeline and outgoing trace links for a change.

## Local delivery selection

Selection is local machine state, not Core data. It lives at:

```text
$UMBRALOOM_HOME/context.yaml
```

Entries are scoped by Core and project; `projectId: null` represents the Core root:

```yaml
schemaVersion: 1
selections:
  - coreId: personal
    projectId: backend
    deliveryId: order-refunds
```

Behavior:

- `delivery list` shows active deliveries in the current Core, filtered to the current project when run inside a project (unless `--project` is given).
- `delivery use <id>` selects an active delivery that includes the current project, or any active delivery when at the Core root.
- A newly created delivery is selected when it includes the current project (or at the Core root).
- Selecting a delivery does not change other projects' selections.
- If a selected delivery is archived, is missing, or no longer includes the project, the stale selection is cleared when resolved.
- Archiving a delivery clears all local selections that point to it.

`status` prints the current Core, project, selected delivery, project membership, stage, spec count, change counts by status, source count, and open task count.

## Locks and failure behavior

- Change operations for an existing change use a delivery-level lock.
- Stage transitions use the same delivery-level lock, so a gate cannot race a change merge.
- Verification merges targets under a spec lock; target validation runs again before version writes.
- Change creation uses a short lock around unique change ID allocation.
- Events and traces append under their own locks.
- If an update target's `baseVersion` is stale at merge time, the merge fails with `SPEC_VERSION_CONFLICT`, specs are untouched, and the change remains `verified`.
- Task and source writes use their own record locks.

See [ADR 0005](adr/0005-delivery-change-and-selection.md), [ADR 0008](adr/0008-stage-workflow.md), [ADR 0009](adr/0009-sources-projects-and-mcp.md), and [Stage Workflow](stage-workflow.md).
