# Stage Workflow

P5 adds a deterministic stage workflow on top of P2 deliveries, specs, and changes. A delivery moves through ordered stages, each bound to a stage specification. The workflow supports an explicit framework-first sequence, stage gates, and re-entry from any completed stage. The engine checks stage state and gates; agents and users still perform the semantic work.

The workflow is intentionally explicit. P5 does not advance or reopen stages automatically when changes or specs are created.

## Default stage plan

Every delivery starts with this ordered plan:

| Stage          | Title        | Required spec kind | Focus                                                     |
| -------------- | ------------ | ------------------ | --------------------------------------------------------- |
| `requirements` | Requirements | `requirement`      | Product intent and acceptance criteria                    |
| `design`       | Design       | `design`           | Architecture, contracts, and constraints                  |
| `framework`    | Framework    | `framework`        | Structural skeleton and interfaces before filling content |
| `fill`         | Fill         | `implementation`   | Behavior and content that fills the framework             |
| `verify`       | Verify       | `verification`     | Verification results and evidence                         |

`framework` always precedes `fill`. A fill stage cannot become active until the framework stage, and all earlier stages, are done. This is the framework-first rule.

Each stage has one status:

- `pending`: not started;
- `active`: the current stage;
- `done`: completed through the gate.

There is at most one active stage. Pending stages follow it, and a delivery with all stages done has no active stage.

The full plan is stored with the delivery at:

```text
<core>/deliveries/<delivery-id>/workflow.yaml
```

The file is created or updated when the workflow first changes. Before that, the engine serves the default plan in memory. The stored plan includes stage IDs, titles, descriptions, required spec kinds, and statuses:

```yaml
schemaVersion: 1
deliveryId: order-refunds
stages:
  - id: requirements
    title: Requirements
    description: Capture product intent and acceptance criteria.
    specKind: requirement
    status: done
  - id: design
    title: Design
    description: Define the architecture, contracts, and constraints.
    specKind: design
    status: active
  - id: framework
    title: Framework
    description: Create the structural skeleton and interfaces before filling content.
    specKind: framework
    status: pending
  - id: fill
    title: Fill
    description: Fill the framework with behavior and content.
    specKind: implementation
    status: pending
  - id: verify
    title: Verify
    description: Verify the delivered behavior and record evidence.
    specKind: verification
    status: pending
```

P5 ships the default plan. Custom stage-plan authoring is not exposed by the CLI yet; the stored format leaves room for it without changing stage state.

## Stage specifications

A stage specification is an ordinary P2 spec whose `kind` matches the stage's `specKind` and whose scope belongs to the delivery:

- a delivery-scoped spec whose `deliveryId` matches the delivery; or
- a project-scoped spec whose `projectId` is one of the delivery's projects.

A stage can use one or more specs. A delivery-scoped spec is the simplest shared stage specification. Project-scoped specs can break a stage into per-project specifications.

Create and change stage specifications through the normal change lifecycle. For example, this target adds a design specification to `order-refunds`:

```yaml
targets:
  - action: add
    specId: design-refunds
    title: Refund design
    kind: design
    scope:
      type: delivery
      deliveryId: order-refunds
    content: Define the refund API and state transitions.
```

The complete change file format is documented in [Deliveries, Specs, and Changes](delivery-and-change.md).

## Stage gates

`stage show` and `stage next` check a gate. A stage is ready to complete when all of these are true:

1. Every earlier stage is done.
2. At least one spec of the stage's `specKind` exists in the delivery scope.
3. No non-archived change targets a spec of that stage. Open changes that add a new spec of the same kind and scope also block the gate.

A spec exists only after its change is archived, so a new stage specification must complete the full change lifecycle before it can satisfy the gate. A proposed, approved, applied, or verified change counts as open and keeps the gate blocked until it is archived.

A blocked `stage next` fails with the gate blockers as its hint. P5 does not provide a bypass. Resolve the missing spec or open changes, then run the command again. The gate does not inspect spec content, task checklists, or verification evidence; those remain part of the change and host workflow.

## Commands

```bash
umbraloom stage list
umbraloom stage show
umbraloom stage show design
umbraloom stage next
umbraloom stage reopen design
```

- `stage list` prints the plan, statuses, and current stage.
- `stage show [stageId]` prints the stage details, its specs, open changes, and gate readiness. Without a stage ID it inspects the active stage.
- `stage next` checks the current stage's gate, marks that stage done, and activates the next pending stage. It fails when the gate is blocked or when no stage is active.
- `stage reopen <stageId>` re-enters a stage; see the next section.

The `status` command also prints the current stage. Stage commands operate on the selected delivery and accept `--delivery <id>` like other delivery-scoped commands.

## Re-entry and supplements

Any stage can be re-entered after its earlier stages are done:

```bash
umbraloom stage reopen design
```

Reopening `design` leaves the earlier `requirements` stage done, marks `design` active, and resets every later stage (`framework`, `fill`, `verify`) to pending. Those later gates must be completed again. Reopening a stage that is already active is a no-op.

Use the change lifecycle when new information arrives:

1. Propose, approve, apply, verify, and archive a change targeting the relevant stage specification. Changes can target any spec in the delivery, including a spec owned by an earlier stage.
2. Reopen the affected stage if the delivery has moved past it. Re-entry resets that stage and every later stage, so the new result is reviewed through the gates again.
3. Advance from the reopened stage after the gate passes.

The workflow does not silently rewind itself when an earlier-stage change is archived. The re-entry is an explicit command. This keeps stage state understandable and lets users finish an in-flight supplement before reopening downstream work.

## Events and persistence

Stage transitions append events to the Core event log:

- `stage.completed` with `stageId` and `nextStageId` (`null` after the final stage);
- `stage.reopened` with `stageId` and `resetStageIds`.

Clients can filter the event log by delivery and type through the engine API. The engine also stores the filled plan at `deliveries/<delivery-id>/workflow.yaml`, so the workflow survives process restarts and session changes.

Stage transitions use the same delivery lock as change operations. Change archives and stage gates therefore observe a consistent delivery state.

## Host commands

P5 adds native host commands for the stage workflow on top of the P4 command surfaces:

- `stage` inspects the stage plan and gate;
- `advance` inspects the current gate and runs `umbraloom stage next` when it is ready;
- `reopen` asks for confirmation, then runs `umbraloom stage reopen <stage-id>`.

The `status` and `propose` prompts also read the stage workflow. `propose` uses the current stage's `specKind` when it adds a stage spec. Generated prompts must not approve a gate, bypass a blocker, or change stage state without a user request. See [Host Adapters and Semantic Skills](hosts-and-skills.md) for generated command invocations.

## Boundaries

P5 does not include:

- custom stage-plan authoring through the CLI;
- automatic stage progression or automatic re-entry;
- semantic validation of specification or verification content;
- task-level completion gates or evidence parsing;
- source connectors, listening, or model calls.

Custom stage plans, automatic policies, and richer evidence checks can be added later as layered policies over the same stage state and change kernel.

See [ADR 0008](adr/0008-stage-workflow.md) for the design decision.
