# Deliveries, Specs, and Changes

P2 adds a deterministic kernel for deliveries, versioned specifications, change proposals, events, knowledge candidates, trace links, and local delivery selection. It does not call a model; later host skills and stages use these primitives. P3 adds module version pins to deliveries; see [Modules, Capabilities, and Version Pinning](modules.md). P5 adds a stage workflow over these records; see [Stage Workflow](stage-workflow.md).

Install the CLI with `npm install -g @umbraloom/cli`; from a built checkout, use `node packages/cli/dist/index.js` in place of `umbraloom` in the examples below.

Unless a command says otherwise, delivery/change/spec/status commands operate on the Core resolved from the current project pointer, or on the default Core when run outside a project. A cross-Core picker and explicit Core arguments are deferred to the host-adapter phase.

## Core layout

A P2 Core stores delivery data alongside the P1 project records:

```text
<core>/
  core.yaml
  projects/
    <project-id>/project.yaml
  deliveries/
    <delivery-id>/
      delivery.yaml
      workflow.yaml
  specs/
    <spec-id>/
      meta.yaml
      v0001.yaml
      v0002.yaml
  changes/
    <change-id>/change.yaml
  events/event-log.jsonl
  traces/links.jsonl
  knowledge/
    <entry-id>.yaml
  .locks/
```

Specs and changes are Core-level records. A spec's scope decides whether it belongs to a delivery or a project. A delivery's `workflow.yaml` is created by P5 when its stage workflow first changes; the stage plan and gates are documented in [Stage Workflow](stage-workflow.md).

## Deliveries

A delivery is created for one or more projects that are already registered in the Core:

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
umbraloom delivery use order-refunds            # select for current Core/project
umbraloom delivery show order-refunds           # details and pinned modules
umbraloom delivery archive order-refunds
```

When run inside a project, `delivery create` includes that project unless `--projects` is given. The new delivery is selected for the current context if the current project is part of it.

## Specs and requirements

A spec is a versioned document identified by a slug ID:

- `title`, `kind`, and `scope`;
- `scope` is either a delivery (`type: delivery`, `deliveryId`) or a project (`type: project`, `projectId`);
- `kind` is a free-form string; use `requirement` for requirement items;
- every accepted version is stored as a complete snapshot under `specs/<id>/vNNNN.yaml`;
- `meta.yaml` records the current version and scope.

Requirements are therefore spec items with `kind: requirement`. A later phase can add more structured requirement operations without changing the identity of specs. P5's default stage plan also uses the kinds `design`, `framework`, `implementation`, and `verification`; a stage gate accepts any spec of the configured kind whose scope belongs to the delivery.

Specs are not created with a standalone command. A spec is created by archiving a change whose target has `action: add`, and it changes through `action: update` targets. Commands:

```bash
umbraloom spec list
umbraloom spec list --kind requirement
umbraloom spec list --project backend
umbraloom spec list --delivery order-refunds
umbraloom spec show req-refunds
umbraloom spec show req-refunds --version 1
```

`spec show` prints the version's source change ID, which is the direct provenance link.

## Changes

A change proposal belongs to one delivery. Its targets can cover delivery-scoped specs and specs of any project in that delivery. The status machine is:

```text
proposed → approved → applied → verified → archived
```

- `proposed`: the change file has been recorded; implementation has not started.
- `approved`: an approver recorded the approval and a content hash.
- `applied`: implementation is reported as done.
- `verified`: verification is reported as done.
- `archived`: all spec targets have been merged into current specs.

Use:

```bash
umbraloom change list
umbraloom change list --delivery order-refunds
umbraloom change show <change-id>
umbraloom change approve <change-id> --by alice
umbraloom change apply <change-id>
umbraloom change verify <change-id>
umbraloom change archive <change-id>
```

`change create` takes a YAML change file. `--delivery` is optional: without it, the selected delivery for the current Core/project context is used. P4 host adapters expose these operations as native host commands, and P5 adds stage commands; see [Host Adapters and Semantic Skills](hosts-and-skills.md).

### Change file

```yaml
title: Add refund specs
description: Initial refund specification set.
targets:
  - action: add
    specId: req-refunds
    title: Refund requirements
    kind: requirement
    scope:
      type: delivery
      deliveryId: order-refunds
    content: Customers can request a refund.
  - action: add
    specId: backend-contract
    title: Backend refund contract
    scope:
      type: project
      projectId: backend
    content: Backend contract.
tasks:
  - id: task-backend
    title: Implement refund API
    projectId: backend
    specIds:
      - backend-contract
    evidence:
      - test:pnpm test
```

- `action: add` needs `specId`, `title`, `kind`, `scope`, and `content`.
- `action: update` needs `specId`, `baseVersion`, and `content`. The new content replaces the old content for that spec; `baseVersion` prevents silently overwriting a newer version.
- `kind` defaults to `requirement`.
- Task fields `projectId`, `status`, `specIds`, and `evidence` have defaults. P2 stores and displays tasks and evidence references as kernel data; dedicated task-update commands are deferred to the execution/stage phases.
- Targets must be unique and must stay inside the delivery's projects. Updates must match the current spec version at creation and again at archive time.

### Approval hash

`change approve` stores:

```yaml
approval:
  contentHash: <sha-256>
  approvedAt: '...'
  approvedBy: alice
```

The hash covers `deliveryId`, `title`, `description`, and the normalized spec targets. It excludes tasks, status, timestamps, and the approval record itself. Any later edit to the normative proposal content causes `apply`, `verify`, or `archive` to fail with an approval mismatch. Re-run `change approve` after reviewing the edited content.

Events recorded for a change are visible in `change show`, and trace links from the archived change are displayed there as well.

## Events, traces, and knowledge

- `events/event-log.jsonl` is an append-only log. Events carry an ID, type, time, optional actor/delivery/change IDs, and a payload. The engine exposes filtering by delivery, change, and type.
- `traces/links.jsonl` is an append-only link log. Archiving adds `change → spec` (`changes`), `change → delivery` (`belongs-to`), and `spec → project/delivery` (`scoped-to`) links.
- `knowledge/<entry-id>.yaml` stores candidate/confirmed/superseded entries with source event IDs. The engine exposes add/get/list with status and delivery filters. A dedicated knowledge CLI is deferred.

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
- If a selected delivery is archived, is missing, or no longer includes the project, the stale selection is cleared when it is next resolved.
- Archiving a delivery clears all local selections that point to it.

The changes and specs of a selection are visible with:

```bash
umbraloom status
```

`status` prints the current Core, project, selected delivery, project membership, current stage, spec count, and change counts by status.

## Locks and failure behavior

- Change operations for an existing change use a delivery-level lock.
- Stage transitions (`stage next` and `stage reopen`) use the same delivery-level lock, so a gate cannot race an archive.
- Change creation also uses a short lock around unique change ID allocation.
- Archiving checks all targets again under a spec lock before writing new spec versions.
- Events and traces append under their own locks.
- If an update target's `baseVersion` is stale at archive time, the archive fails with `SPEC_VERSION_CONFLICT` and leaves the change in `verified` status.
- Approval hash failures leave the change in its current status.

See [ADR 0005](adr/0005-delivery-change-and-selection.md) for the storage and state-machine decisions, and [Stage Workflow](stage-workflow.md) for P5's stage layers.
