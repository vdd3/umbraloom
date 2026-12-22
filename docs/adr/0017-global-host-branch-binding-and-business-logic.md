# ADR 0017: Global host registration, branch-bound Delivery, and Core-level business logic

- Status: accepted; project-level host copies were reintroduced by [ADR 0018](0018-project-level-host-initialization.md) as an explicit mirror of the global integration
- Date: 2026-12-20
- Related: [ADR 0005](0005-delivery-change-and-selection.md), [ADR 0007](0007-host-adapters-and-semantic-skills.md), [ADR 0013](0013-local-core-access-and-capability-skills.md), [ADR 0016](0016-skill-source-directory.md)

## Context

Host commands and capability skills were installed per project, and semantic-skill modules were copied into project host directories. That duplicated a machine-level integration in every repository and kept an installable-skill path that no longer matched the product direction.

Delivery selection was keyed by Core and project only. Multiple Git branches share a project directory, so a selection made on one branch could be used accidentally from another. The product needs one Delivery per branch at a time while allowing a Delivery to span several branches.

Business context only existed as delivery-scoped specs and knowledge. There was no Core-level model of the project's current business logic, so a new delivery had to rediscover the same rules, and archive time did not feed business understanding back into the next delivery.

## Decision

### Global host registration

- Host integration is user-level only. `host install`, `host status`, `host list`, and `host remove` manage files under the user's home and state under `$UMBRALOOM_HOME/hosts`.
- Host installation does not require a Core or an attached project. Project-local host state and project-scoped semantic skills are removed.
- Built-in capability skills remain file-based under `skills/`. Add `umbraloom-preflight` to check Core, project, branch, bound Delivery, and business logic before operations.
- Add the host `setup` command for creating or joining a Core, attaching a project, initializing business logic, and selecting a Delivery.
- Remove the `semantic-skill` module type and host export. New host capability skills are built-in files, not module packages.

### Branch-bound Delivery

- Delivery selection is keyed by Core, project, and branch. A branch binds at most one Delivery; one Delivery may bind multiple branches.
- `delivery use <delivery-id>` is the explicit binding action. `delivery create` never binds automatically.
- The CLI resolves the current Git branch when available. A non-Git directory or detached HEAD resolves to no branch, so selection is not guessed. Users can still bind that context explicitly.
- Branch binding is local context, not Core data; it is not synchronized.

### Core-level business logic

- Add one versioned, Core-level Business Logic model under `business/vNNNN.yaml`.
- Each rule has a stable ID, kind, title, content, optional summary, and project attribution. Versions record their source project set.
- Deltas carry `baseVersion`, source (`initialization` or `delivery`), optional `deliveryId`, project IDs, and `add` / `update` / `remove` operations. The engine rejects stale `baseVersion` values.
- A project's first use establishes a complete baseline. The host Agent analyzes the complete project and writes an initialization delta.
- Archive-time business updates are a host workflow: read the current version, analyze final specs, code, tests, and evidence, apply a delivery delta, then archive. The engine stays deterministic and model-free.
- Project attribution is stored on rules and versions; the overall model is not split into disconnected project stores.
- The rule summary or content is projected into a confirmed Core knowledge entry with kind `business` and a `businessRuleId`. Removing a rule marks its projection `superseded`.

## Consequences

- Each host must be registered once per machine. Generated files no longer travel with a repository.
- The CLI and host commands need Git branch detection for binding and display; non-Git contexts are explicit rather than silently falling back to a project-level selection.
- Semantic-skill module packages and the project-local host state format are gone. The validation stage does not include a migration layer.
- Business logic extraction is a host semantic task, not a deterministic engine capability. The engine validates, versions, applies, and stores the delta and records events.
- The preflight and setup workflows become the entry points for checking and creating the latest business context.
