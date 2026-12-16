# Stage Workflow

The delivery kernel moves a delivery through ordered stages. Each stage is bound to one or more spec kinds, and the workflow supports an explicit framework-first sequence, deterministic gates, and re-entry from any completed stage. The engine checks stage state and gates; agents and users perform the semantic work.

The workflow is intentionally explicit. It does not advance or reopen stages automatically when changes or specs are created.

## Default stage plan

Every delivery starts with this ordered plan:

| Stage             | Title           | Spec kinds                   | Mode  | Focus                                                      |
| ----------------- | --------------- | ---------------------------- | ----- | ---------------------------------------------------------- |
| `requirements`    | Requirements    | `requirement`                | `all` | Product intent and acceptance criteria                     |
| `system-analysis` | System Analysis | `system-analysis`            | `all` | System behavior, contracts, and implementation constraints |
| `framework`       | Framework       | `framework`                  | `all` | Structural skeleton and interfaces before filling content  |
| `fill`            | Fill            | `implementation`             | `all` | Behavior and content that fills the framework              |
| `verify`          | Verify          | `test-analysis`, `test-case` | `any` | Verification through test analysis or test cases           |

`framework` always precedes `fill`. A fill stage cannot become active until the framework stage and all earlier stages are done. This is the framework-first rule.

Each stage has one status:

- `pending`: not started;
- `active`: the current stage;
- `done`: completed through the gate.

There is at most one active stage. Pending stages follow it, and a delivery with all stages done has no active stage.

The full plan is stored with the delivery at:

```text
<core>/deliveries/<delivery-id>/workflow.yaml
```

Before the workflow changes, the engine serves the default plan in memory. The stored plan includes stage IDs, titles, descriptions, required spec kinds, kind mode, and statuses:

```yaml
schemaVersion: 2
deliveryId: order-refunds
stages:
  - id: requirements
    title: Requirements
    description: Capture product intent and acceptance criteria.
    specKinds:
      - requirement
    specKindMode: all
    status: done
  - id: system-analysis
    title: System Analysis
    description: Analyze the system, contracts, and implementation constraints.
    specKinds:
      - system-analysis
    specKindMode: all
    status: active
  - id: framework
    title: Framework
    description: Create the structural skeleton and interfaces before filling content.
    specKinds:
      - framework
    specKindMode: all
    status: pending
  - id: fill
    title: Fill
    description: Fill the framework with behavior and content.
    specKinds:
      - implementation
    specKindMode: all
    status: pending
  - id: verify
    title: Verify
    description: Verify the delivered behavior using test analysis or test cases.
    specKinds:
      - test-analysis
      - test-case
    specKindMode: any
    status: pending
```

The `specKindMode` controls gate matching:

- `all`: every listed kind needs at least one spec;
- `any`: at least one listed kind needs a spec.

The default verify stage uses `any`, so a delivery can provide either a test-analysis spec or test-case spec. If neither exists, the host can generate a test-analysis proposal from the requirements or system-analysis specs; the user still applies it.

### Custom stage plans

A delivery can replace the default plan before any stage is done:

```bash
umbraloom stage plan show
umbraloom stage plan set order-refunds -f plan.yaml
```

The plan file defines stage order and names without runtime statuses:

```yaml
schemaVersion: 2
stages:
  - id: discovery
    title: Discovery
    description: Understand the requirement.
    specKinds:
      - requirement
    specKindMode: all
  - id: build
    title: Build
    description: Implement and verify the requirement.
    specKinds:
      - implementation
    specKindMode: all
```

The file is validated for duplicate stage IDs and valid spec kinds. `stage plan set` writes the workflow with the first stage active and all later stages pending, then emits `stage.plan-set`. It is allowed only for an active delivery and only while no stage is done; after completion has started it returns `STAGE_PLAN_LOCKED`. This prevents a plan replacement from silently discarding progress. `stage plan show` prints the stage definitions; `stage list` continues to print statuses and the current stage.

## Stage specifications

A stage specification is an ordinary versioned spec whose `kind` matches one of the stage's `specKinds` and whose scope belongs to the delivery:

- a delivery-scoped spec whose `deliveryId` matches the delivery; or
- a project-scoped spec whose `projectId` is one of the delivery's projects.

Create and change stage specifications through the normal change lifecycle. For example, this target adds a test-analysis specification to `order-refunds`:

```yaml
targets:
  - action: add
    specId: test-refunds
    title: Refund test analysis
    kind: test-analysis
    scope:
      type: delivery
      deliveryId: order-refunds
    content: Verify refund requests at 0, 29, and 30 days.
```

The complete change file format is documented in [Deliveries, Specs, and Changes](delivery-and-change.md).

## Stage gates

`stage show` and `stage next` check a gate. A stage is ready to complete when all of these are true:

1. Every earlier stage is done.
2. The stage's required spec kinds satisfy `specKindMode`.
3. No non-merged change targets a spec of the stage's candidate kinds, or adds a new spec of one of those kinds in the delivery scope.

A spec exists only after its change is merged. A proposed, applied, or verified change counts as open and keeps the gate blocked until its verification merges the targets.

A blocked `stage next` fails with the gate blockers as its hint. The workflow provides no bypass. Resolve missing specs or open changes, then run the command again. The gate does not inspect spec content, change task plans, or verification evidence; those remain part of the change and host workflow. Plan completeness is advisory: missing or unfinished tasks do not block a stage gate, and hosts can revise plans while implementation is in progress.

## Commands

```bash
umbraloom stage list
umbraloom stage show
umbraloom stage show system-analysis
umbraloom stage next
umbraloom stage reopen system-analysis
umbraloom stage plan show
umbraloom stage plan set order-refunds -f plan.yaml
```

- `stage list` prints the plan, statuses, required kinds, and current stage.
- `stage show [stageId]` prints stage details, its specs, open changes, required kinds, missing kinds, and gate readiness. Without a stage ID it inspects the active stage.
- `stage next` checks the current stage's gate, marks that stage done, and activates the next pending stage. It fails when the gate is blocked or when no stage is active.
- `stage reopen <stageId>` re-enters a stage; see the next section.

The `status` command also prints the current stage. Stage commands operate on the selected delivery and accept `--delivery <id>` like other delivery-scoped commands.

## Re-entry and supplements

Any stage can be re-entered after its earlier stages are done:

```bash
umbraloom stage reopen system-analysis
```

Reopening `system-analysis` leaves earlier `requirements` done, marks `system-analysis` active, and resets every later stage (`framework`, `fill`, `verify`) to pending. Those later gates must be completed again. Reopening a stage that is already active is a no-op.

Use the change lifecycle when new information arrives:

1. Create a proposal targeting the relevant stage specification.
2. Apply it, implement the change using the host's tools, and verify it. `change verify` merges the targets into current specs.
3. Reopen the affected stage if the delivery has moved past it. Re-entry resets that stage and every later stage, so the new result is reviewed through the gates again.
4. Advance from the reopened stage after the gate passes.

The workflow does not silently rewind itself when an earlier-stage change is merged. The re-entry is an explicit command. This keeps stage state understandable and lets users finish an in-flight supplement before reopening downstream work.

## Events and persistence

Stage transitions append events to the Core event log:

- `stage.completed` with `stageId` and `nextStageId` (`null` after the final stage);
- `stage.reopened` with `stageId` and `resetStageIds`;
- `stage.plan-set` with the new stage IDs.

Stage transitions use the same delivery lock as change operations, so change merges and stage gates observe a consistent state. The delivery's `workflow.yaml` stores the filled plan and statuses.

Delivery completion is separate from stage progression. After every stage is done, all changes are merged, and no onboarding tasks remain open, `umbraloom delivery archive <delivery-id>` archives the completed requirement in the Core. A Change is never archived individually; `change verify` merges it. See [Project Onboarding and Delivery Archive](project-onboarding.md).

## Host commands

Hosts install commands for the stage workflow and lifecycle:

- `status`, `propose`, `apply`, `revise`, `verify`, and `archive` cover the delivery lifecycle and live plan revisions;
- `stage` inspects the stage plan and gate;
- `advance` inspects the current gate and runs `umbraloom stage next` when it is ready;
- `reopen` asks for confirmation, then runs `umbraloom stage reopen <stage-id>`.

The `verify` prompt checks for test analysis or test cases and has the host generate a test-analysis proposal when neither exists. The `archive` prompt archives the completed delivery only. There is no approval command. See [Host Adapters and Semantic Skills](hosts-and-skills.md) for generated command invocations.

## Boundaries

The workflow does not include:

- shared stage-plan templates or host-specific plan definitions;
- automatic stage progression or automatic re-entry;
- semantic validation of specification or verification content;
- automatic execution of tests or code changes by the engine;
- provider authentication, permissions, or external source fetches.

Custom stage plans, automatic policies, and richer evidence checks can be added as layered policies over the same stage state and change kernel.

See [ADR 0008](adr/0008-stage-workflow.md) for the original stage workflow decision, [ADR 0009](adr/0009-sources-projects-and-mcp.md) for the typed-stage, source, and lifecycle revisions, [ADR 0010](adr/0010-live-plan-revisions.md) for live plan revisions, and [ADR 0011](adr/0011-memory-recall-evidence-and-custom-plans.md) for custom plans and memory controls.
