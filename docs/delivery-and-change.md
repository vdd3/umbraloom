# Deliveries, Specs, and Changes

English | [简体中文](delivery-and-change.zh-CN.md)

The delivery kernel stores deliveries, versioned specifications, change proposals, tasks, verification evidence, events, knowledge candidates, trace links, and local delivery selection. It does not call a model. Hosts, stage templates, and sources use these deterministic primitives.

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
      workflow.yaml              # optional custom stage template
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
  evidence/
    <evidence-id>.yaml
  events/event-log.jsonl
  traces/links.jsonl
  knowledge/
    <entry-id>.yaml
  .locks/
```

Specs, changes, sources, and tasks are Core-level records whose scope decides which delivery or project they belong to. A delivery's `workflow.yaml` stores a custom stage template; the default template is served in memory when no custom file exists. See [Core-Led Iteration and Stage Templates](core-led-iteration.md), [Sources](sources.md), and [Project Onboarding and Delivery Archive](project-onboarding.md).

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
umbraloom delivery archive order-refunds -n "Refund requirement completed."
```

When run inside a project, `delivery create` includes that project unless `--projects` is given. It never selects or binds a delivery; run `delivery use` explicitly.

`delivery archive` is the terminal completion action for a requirement. It requires every change to be merged and no open tasks. Stale specifications are reported but do not block archive. The optional `-n/--note` stores a completion summary on the delivery; it is not an approval gate. The delivery stays in the Core with all of its sources, snapshots, specs, changes, evidence, events, traces, and tasks preserved.

## Specs and requirements

A spec is a versioned document identified by a slug ID:

- `title`, `kind`, and `scope`;
- `scope` is either a delivery (`type: delivery`, `deliveryId`) or a project (`type: project`, `projectId`);
- `kind` is a free-form string; common kinds include `requirement`, `system-analysis`, `framework`, `implementation`, `test-analysis`, and `test-case`;
- every accepted version is stored as a complete snapshot under `specs/<id>/vNNNN.yaml`;
- `meta.yaml` records the current version and scope.

Requirements are spec items with `kind: requirement`. Product requirements, system analysis, and test analysis are all ordinary specs under the same versioning and change rules. Stage templates recommend which spec kinds belong to each stage; they do not gate creation or updates. A requirement can be revised at any time through a Change.

A spec version records its `basis`: references to the Core sources, knowledge, evidence, or upstream specification versions it derives from. The engine resolves these references to concrete pinned versions or revisions when a Change is verified. `spec stale` and `spec impact` use those pins to report affected specifications. See [Core-Led Iteration and Stage Templates](core-led-iteration.md) for the model and Change `basis` syntax.

Specs are not created with a standalone command. A spec is created by merging a change whose target has `action: add`, and it changes through `action: update` targets. Commands:

```bash
umbraloom spec list
umbraloom spec list --kind requirement
umbraloom spec list --project backend
umbraloom spec show req-refunds
umbraloom spec show req-refunds --version 1
umbraloom spec stale --delivery order-refunds
umbraloom spec impact req-refunds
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
umbraloom change revise add-refund-days --file revision.yaml
umbraloom change evidence add-refund-days -s "Refund tests passed" --command "pnpm test"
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
    basis:
      - type: source
        id: refund-brief
  - action: update
    specId: req-refund-window
    baseVersion: 1
    content: Refund window is 30 calendar days.
```

An update target that omits `basis` keeps the previous version's basis; an explicit empty list clears it. References are resolved to current versions at verification, including projected versions when the same Change updates an upstream specification.

### Living task plans and revisions

A change's `tasks` are its implementation plan. Each task has `projectId`, `status` (`todo`, `doing`, `done`), `specIds`, and `evidence`. These tasks are stored with the change and displayed by `change show`. They are separate from project onboarding `task` records; onboarding tasks cover missing project specifications, while change tasks cover implementation of an active change.

The plan is a living checklist, not a frozen contract. A host can create or refine it after `change apply` from the change's target specs and related Core basis. The host reads the specs, uses its own reasoning to split work, references spec IDs on each task, and records the result through `change revise`.

`change revise` accepts a YAML file with any subset of `title`, `description`, `targets`, or `tasks`. Targets and tasks are replaced as complete lists; omitted fields stay unchanged. A revision is allowed while the change is `proposed`, `applied`, or `verified`, and is rejected after merge. The Core records each revision as a `change.revised` event. It does not introduce a new lifecycle state and does not require re-applying the change.

```yaml
tasks:
  - id: refund-window
    title: Implement the 30-day refund window
    projectId: backend
    status: doing
    specIds:
      - req-refunds
      - system-refunds
    evidence:
      - test:refund-window
  - id: refund-screen
    title: Update the refund screen
    projectId: frontend
    status: todo
    specIds:
      - req-refunds
    evidence: []
```

Plan completeness is diagnostic, not a hard gate. `change show` reports:

- target specs that are not referenced by any task;
- tasks that are still `todo` or `doing`;
- total and completed task counts.

`change verify` prints these warnings but still verifies and merges the current targets. A user can accept an incomplete plan, revise it first, or create a new change later. The Core still enforces structural correctness: target scope, duplicate IDs, `baseVersion` validation, and merge conflicts. This follows the live-artifact model used by [OpenSpec](https://github.com/Fission-AI/OpenSpec/blob/main/docs/editing-changes.md): the plan can change while work is in progress, and after the change is merged, follow-up work belongs in a new change.

### Verification evidence

Evidence is optional audit material linked to a delivery and a change:

```bash
umbraloom change evidence add-refund-days \
  -s "Refund API tests passed" \
  --command "pnpm test" \
  -u https://ci.example.test/runs/1
```

Evidence records store a kind, summary, optional command/URL, timestamp, and metadata. They are appended under `evidence/<id>.yaml` and emit `evidence.recorded`. `change evidence` is allowed for a merged change while its delivery is active; archived deliveries are read-only.

Evidence never blocks `change verify`. It records test commands, result summaries, CI links, and manual findings for review and later recall. See [Knowledge, Recall, and Evidence](memory-and-recall.md).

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
- `change.revised` events record changes to a change's title, targets, or task plan while it is still active.
- Knowledge events are `knowledge.added` and `knowledge.status-changed`; verification evidence emits `evidence.recorded`.
- `traces/links.jsonl` is an append-only link log. Merging adds `change → spec` (`changes`), `change → delivery` (`belongs-to`), and `spec → project/delivery` (`scoped-to`) links. Sources also add `source → project/delivery` links.
- `knowledge/<entry-id>.yaml` stores candidate, confirmed, and superseded entries with source event IDs. The engine and CLI expose add/get/list/status changes, knowledge browsing, and recall.

These records are queryable through the engine API. `change show` also prints the event timeline and outgoing trace links for a change.

## Local delivery selection

Selection is local machine state, not Core data. It lives at:

```text
$UMBRALOOM_HOME/context.yaml
```

Entries are scoped by Core, project, and branch; `projectId: null` represents the Core root and `branch: null` represents the non-Git or detached context:

```yaml
schemaVersion: 1
selections:
  - coreId: personal
    projectId: backend
    branch: feat/refunds
    deliveryId: order-refunds
```

Behavior:

- A branch binds at most one Delivery. One Delivery can bind multiple branches.
- `delivery list` shows active deliveries in the current Core, filtered to the current project when run inside a project (unless `--project` is given).
- `delivery use <id>` binds an active delivery that includes the current project, or any active delivery when at the Core root, to the current branch.
- `delivery create` never selects or binds a Delivery. Run `delivery use` explicitly after the user chooses.
- Selecting a delivery does not change other branches or projects. A non-Git directory or detached HEAD resolves to no branch; no selection is guessed.
- If a selected delivery is archived, is missing, or no longer includes the project, the stale selection is cleared when resolved.
- Archiving a delivery clears all local selections that point to it, across branches.

`status` prints the current Core, project, branch, bound Delivery, business logic version, project membership, stage template, spec count with stale count, change counts by status, source count, and open task count.

## Locks and failure behavior

- Change operations for an existing change use a delivery-level lock.
- Stage template changes use the same delivery-level lock; there are no stage transitions or gates.
- Verification merges targets under a spec lock; target validation runs again before version writes.
- Change creation uses a short lock around unique change ID allocation.
- Events and traces append under their own locks.
- If an update target's `baseVersion` is stale at merge time, the merge fails with `SPEC_VERSION_CONFLICT`, specs are untouched, and the change remains `verified`.
- Task and source writes use their own record locks.

See [ADR 0005](adr/0005-delivery-change-and-selection.md), [ADR 0008](adr/0008-stage-workflow.md), [ADR 0009](adr/0009-sources-projects-and-mcp.md), [ADR 0010](adr/0010-live-plan-revisions.md), [ADR 0011](adr/0011-memory-recall-evidence-and-custom-plans.md), [ADR 0012](adr/0012-remove-mcp-and-use-local-core.md), [ADR 0015](adr/0015-core-led-iteration-and-stage-templates.md), and [Core-Led Iteration and Stage Templates](core-led-iteration.md).
