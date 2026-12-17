# ADR 0008: Delivery stage workflow, stage gates, and re-entry

- Status: accepted; typed spec kinds, merged-change gates, and delivery-level archive superseded by [ADR 0009](0009-sources-projects-and-mcp.md); stage gates and re-entry superseded by [ADR 0015](0015-core-led-iteration-and-stage-templates.md)
- Date: 2026-12-15
- Related: [ADR 0005](0005-delivery-change-and-selection.md) (delivery and change kernel), [ADR 0007](0007-host-adapters-and-semantic-skills.md) (host command surfaces)

## Context

P2 provides versioned specs and a change lifecycle, but it has no concept of progress through a delivery. P4 exposes the change lifecycle through host commands and leaves stage semantics to P5. The product requires stage specifications, a framework-first sequence, deterministic gates, and the ability to supplement or revise an earlier stage without overwriting approved facts.

The stage workflow must not create a second spec store or a second change state machine. Specs remain the normative artifacts, changes remain the approval and provenance path, and stages orchestrate those existing records. Progression is manual initially; there is no automatic listener or model-driven transition.

## Decision

- Model an ordered stage plan on each delivery. A stage definition has an ID, title, description, required spec kind, and one of three statuses: `pending`, `active`, or `done`.
- Ship a default plan: `requirements` (`requirement`), `design` (`design`), `framework` (`framework`), `fill` (`implementation`), and `verify` (`verification`). Framework precedes fill, so the default workflow enforces framework-first delivery through stage ordering and gates.
- Store the plan and its statuses at `deliveries/<delivery-id>/workflow.yaml` in the Core. Before the workflow changes, the engine serves the default plan in memory. A stage transition writes the complete plan.
- Enforce a single active stage, done stages before the active stage, and pending stages after it. A workflow with a pending stage must have an active stage; a fully completed workflow has none.
- Define a stage gate over the existing kernel: every earlier stage must be done, at least one spec of the stage's `specKind` must belong to the delivery (delivery scope or a delivery project), and no non-archived change may target those specs or add a new spec of the same kind and delivery scope.
- Treat stage gates as deterministic checks only. Stage specs are created and changed through the normal change lifecycle, and the gate does not parse specification content or task evidence.
- Provide explicit `stage list`, `stage show`, `stage next`, and `stage reopen` commands. `stage next` advances only the active stage. `stage reopen <stage-id>` requires earlier stages to be done, activates the target, and resets the target's later stages to pending.
- Keep re-entry explicit. Archiving an earlier-stage change does not silently rewind the workflow. New information is recorded as a change, and the user re-enters an affected stage when needed.
- Append `stage.completed` and `stage.reopened` events for audit. Stage transitions use the delivery lock shared with change operations so gates and change archives observe a consistent state.
- Extend generated host command surfaces with `stage`, `advance`, and `reopen`. Existing lifecycle prompts retain their gates; `status` and `propose` read the stage workflow, and no generated prompt advances or reopens a stage without a user request.
- Expose stage summaries through `umbraloom status`. P5 does not expose custom stage-plan authoring; the stored plan format keeps that option open.

## Consequences

- Stage status is a small deterministic state machine that builds on existing specs and changes. It does not duplicate approval hashes, spec versions, or change provenance.
- A stage can use shared delivery specs or per-project specs. Stage completion requires at least one matching spec, not every project individually.
- A gate can be blocked by an open change that adds a same-kind spec before that spec exists, because the pending target is visible in the change record.
- Reopening a stage clears later completion even when their specs still exist. Those later stages must pass their gates again, which is deliberate: an upstream revision makes downstream work untrusted until rechecked.
- Because re-entry is explicit, users and host agents must run `stage reopen` after adding a supplement that moves the workflow backward. The workflow stays predictable and does not change stage state as a side effect of archiving a change.
- The default plan is framework-first, but a future custom plan need not use the same stage names. The framework-first invariant is a property of the default plan plus ordered gates, not a hard-coded check on the word `framework`.
- The workflow remains host-independent. P5 adds prompts around CLI commands rather than moving stage rules into a particular host.
