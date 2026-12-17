# ADR 0015: Core-led iteration and stage templates

- Status: accepted
- Date: 2026-12-17
- Supersedes: stage gates, stage status, and stage re-entry from [ADR 0008](0008-stage-workflow.md), [ADR 0009](0009-sources-projects-and-mcp.md), [ADR 0010](0010-live-plan-revisions.md), and [ADR 0011](0011-memory-recall-evidence-and-custom-plans.md)
- Related: [ADR 0011](0011-memory-recall-evidence-and-custom-plans.md), [ADR 0014](0014-local-core-replica-and-sync.md)

## Context

The P5 stage workflow made delivery order, completion, and document validity one state machine. A stage had a status; `stage next` checked required spec kinds and open changes; `stage reopen` reset later stages. That model is too heavy for real iteration. A requirement can be revised while implementation is in progress, and downstream design and test documents may need to change with it. Reopening a previous stage destroys completion state and turns a document relationship into a control-flow rule.

The Core is the durable basis for a requirement: sources and snapshots, knowledge, evidence, and accepted specifications. The product should make that basis drive the specifications rather than make users advance a sequence of stages.

## Decision

- Keep stages only as a **stage template**: a list of recommended specification kinds and their default order. It has no status, active stage, completion gate, or re-entry.
- Remove `stage next`, `stage reopen`, stage status persistence, and stage completion/re-entry events. Keep `stage list`, `stage show`, and `stage plan show/set`. A custom template may be changed at any time for an active delivery.
- Treat the requirement specification as the root of the specification graph. Do not introduce a separate requirement entity yet.
- Add `basis` to specification versions. A version can reference:
  - a specification version;
  - a source snapshot version;
  - a knowledge entry revision;
  - an evidence revision.
- A Change target may declare `basis` inputs with `type` and `id`. At verification, the engine resolves each input to a current pin. For specifications updated in the same Change, it resolves the projected new version so target order does not matter. An update that omits `basis` preserves the previous basis; an explicit empty list clears it.
- Add a deterministic specification graph service:
  - `spec show` reports the basis and whether it is current;
  - `spec stale` lists specifications whose basis has moved;
  - `spec impact <spec-id>` reports direct and transitive dependents.
- Staleness and impact are advisory. They do not block verification, stage template changes, or delivery archive. The host agent updates affected specifications through new Changes when appropriate.
- Keep the Change lifecycle `proposed → applied → verified → merged`. Requirements can be changed at any time through Changes; there is no stage re-entry.
- Remove the generated host commands `advance` and `reopen`. Keep `stage` as a template/guidance command and update lifecycle prompts to use basis, stale, and impact.
- The delivery archive condition becomes: every Change merged and no open tasks. Stale specifications are reported but never block archive.
- Old persisted `workflow.yaml` files with stage statuses are read as templates; their statuses are ignored and the next write uses schema version 3. Old specification versions have an empty basis and can acquire references through later Changes.

## Consequences

- Stages remain a useful orientation device without controlling delivery progress.
- A requirement change can be recorded at any time and its downstream effects are visible through the basis graph.
- Document regeneration stays semantic work for the host agent; the engine only validates, pins, and reports relationships.
- Staleness is only as useful as the basis references the host records. Existing specs need basis backfill through Changes.
- Cycles in specification basis are tolerated by impact traversal; direct self-reference is rejected.
- Removing `advance` and `reopen` simplifies host integration and avoids a second steering mechanism that conflicts with iterative Changes.
- Framework-first remains a default template order and host guidance, not a hard rule.
