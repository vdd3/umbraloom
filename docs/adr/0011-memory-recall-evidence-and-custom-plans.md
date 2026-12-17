# ADR 0011: Memory recall, optional evidence, and custom stage plans

- Status: accepted; stage-plan lock superseded by [ADR 0015](0015-core-led-iteration-and-stage-templates.md)
- Date: 2026-12-16
- Related: [ADR 0008](0008-stage-workflow.md), [ADR 0009](0009-sources-projects-and-mcp.md), [ADR 0010](0010-live-plan-revisions.md), [ADR 0012](0012-remove-mcp-and-use-local-core.md)

## Context

The P6 delivery loop covers sources, stages, change planning/revision, verification merge, and delivery archive. It does not yet make completed requirements easy to reuse: knowledge was stored but had no CLI surface, there was no cross-delivery recall, and verification evidence was not recorded in the Core. Custom stage plans and an optional completion note were also missing.

External source automation is deliberately deferred pending research into the right host-driven integration model. This ADR scopes the remaining loop-completion work and keeps Delivery as the requirement container.

## Decision

- Keep Delivery as the unit of a completed requirement. Do not introduce a separate Requirement entity in this phase.
- Add a knowledge lifecycle: `candidate`, `confirmed`, and `superseded`. Expose add/list/show/confirm/supersede through the CLI and status-change events.
- Add `umbraloom recall`. Recall uses deterministic text matching across archived deliveries, their specs and sources, and confirmed non-superseded knowledge. Active deliveries and candidate knowledge are opt-in. No vector store, embedding model, or ranking model is introduced.
- Keep the Core independent of semantic judgment: the host agent interprets recall results and decides which records matter.
- Record verification evidence as separate optional records linked to a delivery and change. Evidence can be recorded while the delivery is active, does not block verification or stage gates, and is rejected after delivery archive. `change show` exposes it.
- Allow a delivery's stage plan to be replaced before any stage is done. Store the custom plan in the existing workflow schema, validate stage IDs and spec kinds, and emit `stage.plan-set`. Reject later replacement with `STAGE_PLAN_LOCKED`. Do not add global stage templates.
- Add an optional `archiveNote` to `delivery archive`; it is a completion summary, not an approval. Archive remains an explicit user action.
- Leave external source automation, provider authentication, and automatic sync out of P7. Use host tools for remote content.
- Keep approval, permissions, sign-off, and mandatory evidence out of the Core.

## Consequences

- Completed deliveries become searchable without changing the existing spec and change model.
- Recall results are explainable and deterministic, but not semantically ranked. Hosts can refine the query and inspect full records.
- Evidence is audit material rather than a hard gate. Users can verify without it, and can add it for a merged change while the delivery is still active.
- Custom stage plans are safe for new work but deliberately restricted once progress begins; teams needing a different workflow should choose it before the first stage completes or create a new delivery.
- There is no separate requirement entity. Multiple independent requirements should be separate deliveries.
- Source automation remains a future phase behind explicit research, not an implicit dependency of the core loop.
