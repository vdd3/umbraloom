# Business Logic

English | [简体中文](business-logic.zh-CN.md)

Business Logic is the Core-level model of what a project does. It is not a delivery-scoped specification and not a host skill. It is versioned, carries project attribution, and is updated from:

- a one-time project baseline;
- incremental Business Logic deltas produced from completed deliveries.

The latest Business Logic is the business context for the next delivery.

## Model

There is one overall Business Logic model per Core. Each version is stored under `business/vNNNN.yaml`.

A rule has a stable ID:

```yaml
id: refund-window
kind: rule
title: Refund window
content: Refunds are allowed within 14 days after delivery.
summary: Refund window is 14 days.
projectIds:
  - refund-service
```

`kind` is one of `rule`, `entity`, `process`, `invariant`, or `term`. `projectIds` attributes a rule to projects; an empty list means it is Core-wide.

A version records:

```yaml
schemaVersion: 1
version: 2
baseVersion: 1
source: delivery
deliveryId: order-refunds
projectIds:
  - refund-service
  - billing-service
createdAt: 2026-12-20T10:00:00.000Z
rules: []
```

`source` is `initialization` for a project baseline and `delivery` for an archive-time increment. `projectIds` lists all projects initialized into the model.

## Delta format

Business changes are applied as deltas, not by replacing the whole model.

```yaml
schemaVersion: 1
baseVersion: 1
source: delivery
deliveryId: order-refunds
projectIds:
  - refund-service
operations:
  - op: update
    ruleId: refund-window
    content: Refunds are allowed within 14 days after delivery.
    summary: Refund window is 14 days.
  - op: add
    rule:
      id: refund-audit
      kind: invariant
      title: Refund audit
      content: Partial refunds require an audit entry.
      summary: Partial refunds are audited.
      projectIds:
        - refund-service
  - op: remove
    ruleId: legacy-refund-threshold
```

- `add` requires a stable, unused `rule` ID.
- `update` changes only the supplied fields.
- `remove` removes the rule.
- `baseVersion` must match the current Business Logic version. Use `null` only when no Business Logic exists.
- If the base version conflicts, read the current version again and regenerate the delta.

All IDs must be lowercase letters, digits, and hyphens.

## Initialization

The first time a project is used, the host Agent analyzes the complete project codebase, its existing specifications, and its documentation. It creates an initialization delta:

```yaml
schemaVersion: 1
baseVersion: null
source: initialization
deliveryId: null
projectIds:
  - refund-service
operations:
  - op: add
    rule:
      id: refund-window
      kind: rule
      title: Refund window
      content: Refunds are allowed within 7 days after delivery.
      summary: Refund window is 7 days.
      projectIds:
        - refund-service
```

Apply it with:

```bash
umbraloom business apply --file .umbraloom/drafts/business-baseline.yaml
```

If an overall Business Logic already exists for other projects, set `baseVersion` to its current version instead of `null`. The new project's rules are added to the overall model.

Initialization is a host semantic task. The engine validates and stores the delta.

## Archive-time increment

The host `archive` workflow reads the latest Business Logic, analyzes the delivery's final specifications, code changes, tests, and evidence, and writes a delivery delta under `.umbraloom/drafts/`. It sets `source: delivery`, `deliveryId`, `projectIds`, and operations for business rules that were added, changed, or removed.

```bash
umbraloom business apply --file .umbraloom/drafts/business-<delivery-id>.yaml
umbraloom delivery archive <delivery-id>
```

The engine checks `baseVersion`, applies the delta, and records a new Business Logic version. The delivery archive then records the completed delivery.

## Reading the latest Business Logic

```bash
umbraloom business show
umbraloom business show --all
umbraloom business show --project refund-service
```

`show` prints the current version, projects, and rules. Inside a project, the default view includes Core-wide rules and rules attributed to that project; `--all` shows the complete overall model. `--project` selects another project's view.

The preflight skill runs `umbraloom business show` before delivery work. Host commands read the latest Business Logic before planning and archive deltas.

## Knowledge projection

Each rule's `summary` (or `content` when no summary is present) is projected into a confirmed Core knowledge entry with kind `business` and a `businessRuleId` link. The knowledge entry provides a short, searchable view of the rule; the Business Logic version remains the source of truth.

When a rule is removed, its projected knowledge entry is marked `superseded`. Editing the Business Logic through a later delta refreshes the projection.
