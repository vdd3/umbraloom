# ADR 0005: Delivery, specification, change, and selection model

- Status: accepted; change approval, archive, and merge semantics superseded by [ADR 0009](0009-sources-projects-and-mcp.md)
- Date: 2026-12-14
- Related: [ADR 0006](0006-module-store-and-pinning.md) (module version pinning)

## Context

P2 needs a deterministic kernel for cross-project delivery: a delivery can include several projects, a change can target several specs, and approved changes must produce traceable spec versions. The Core must remain backend-agnostic, and local choices such as the active delivery must not leak into shared Core data.

## Decision

- Store deliveries at `deliveries/<delivery-id>/delivery.yaml` with project IDs, a `status` of `active` or `archived`, and a `moduleVersions` field. P3 later implements this field as delivery module version pinning; see ADR 0006.
- Store specs at `specs/<spec-id>/`. Each spec has one resolved scope (delivery or project), a free-form `kind`, a current version pointer, and complete version snapshots in `vNNNN.yaml` files.
- Represent requirements as specs with `kind: requirement`.
- Store changes at `changes/<change-id>/change.yaml`. A change belongs to one delivery and has a state machine `proposed → approved → applied → verified → archived`.
- Represent a change target as either:
  - `add`: a complete new spec with title, kind, scope, and content;
  - `update`: a complete replacement for an existing spec, bound to `baseVersion`.
- Validate that add/update scopes belong to the change's delivery at proposal creation and again at archive.
- Bind approval to a SHA-256 hash of the delivery ID, title, description, and normalized targets. Tasks, status, timestamps, and approval metadata are excluded so execution bookkeeping does not invalidate normative approval.
- Create spec versions only when a change is archived. A failed archive leaves specs untouched and the change in `verified`.
- Use a delivery-level lock for change operations, a short change-ID allocation lock on create, and a spec lock around archive target validation and version writes.
- Store events and trace links as append-only JSONL logs. Store knowledge candidates as individual YAML files. Derive primary provenance from spec versions (`changeId`) and record additional graph links on archive.
- Store local delivery selection in `$UMBRALOOM_HOME/context.yaml`, keyed by Core ID and optional project ID (`null` means Core root). Selection validates that the delivery is active and includes the project. Archiving clears selections, and stale selections are cleared lazily on resolution.
- Keep the CLI's Core resolution based on the project pointer (if present) or the default Core. Cross-Core selection UI and explicit Core arguments are deferred.

## Consequences

- Specs are the single versioned baseline for delivery and project facts; requirements remain navigable by `kind`.
- Full-content update targets are simple and unambiguous for the deterministic kernel. Structured line-level patches can be added later without changing spec identity or version storage.
- A change can span projects only when they are members of its delivery.
- Approval hashes detect edited proposal content, but tasks and evidence can be updated independently as execution details.
- Events, traces, and versions are independently durable records; a filesystem failure between writes can still leave a recoverable partial state. No transactional storage guarantee is claimed in P2.
- Tasks and evidence are stored with the change. Dedicated mutation commands are deferred until the execution phases.
- The local selection store is deliberately not part of a Core, so a team repository never contains another member's selected delivery.
