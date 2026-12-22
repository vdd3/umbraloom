# Knowledge, Recall, and Evidence

English | [简体中文](memory-and-recall.zh-CN.md)

Completed deliveries remain in the Core. P7 adds the surfaces that let users and hosts use that history: durable knowledge entries, cross-delivery recall, optional verification evidence, and an optional delivery completion note.

The Core stays deterministic. It does not embed a vector database or call a model. Recall uses explicit text matching; the host agent can interpret and rank the returned records semantically.

## Knowledge

A knowledge entry is a durable statement that can outlive one delivery:

```yaml
schemaVersion: 1
id: kn-12
kind: decision
title: Refund window
content: Refunds are allowed within 30 days of purchase.
status: confirmed
deliveryId: order-refunds
sourceEventIds:
  - evt-4
createdAt: '2026-03-01T10:00:00.000Z'
updatedAt: '2026-03-01T10:05:00.000Z'
```

- `kind` is free-form, for example `decision`, `glossary`, `constraint`, or `note`.
- `status` is `candidate`, `confirmed`, or `superseded`.
- `deliveryId` may be null for Core-wide knowledge.
- `sourceEventIds` links a knowledge entry to source events.
- Entries live at `knowledge/<id>.yaml`.

Commands:

```bash
umbraloom knowledge add "Refund window" \
  --kind decision --core \
  --content "Refunds are allowed within 30 days."

umbraloom knowledge add "Meeting decision" \
  --kind decision -f meeting-decision.md

umbraloom knowledge list
umbraloom knowledge list -s confirmed -k decision
umbraloom knowledge show kn-12
umbraloom knowledge confirm kn-12
umbraloom knowledge supersede kn-12
```

`knowledge add` uses the delivery bound to the current branch by default and accepts `--delivery <id>` or `--core`. `--file` and `--content` are mutually exclusive. `knowledge list` shows all statuses unless filtered. Business rule summaries are projected as Core knowledge entries with kind `business` and a `businessRuleId`; see [Business Logic](business-logic.md).

Status changes emit `knowledge.status-changed`; additions emit `knowledge.added`. Candidate entries are kept for review and can be excluded from recall.

## Recall

`umbraloom recall <query>` searches requirement memory:

```bash
umbraloom recall "refund window"
umbraloom recall "refund window" --all
umbraloom recall "refund window" --candidates
umbraloom recall "refund window" --limit 10
```

By default recall searches:

- archived deliveries;
- specs belonging to those deliveries and their projects;
- sources in those deliveries, their projects, and Core-wide sources;
- confirmed, non-superseded knowledge whose delivery is archived or whose scope is Core-wide.

`--all` includes active deliveries and their records. `--candidates` also includes candidate knowledge. Superseded knowledge is never returned by recall; use `knowledge list --status superseded` to inspect it.

Each result includes:

- `type`: `delivery`, `spec`, `source`, or `knowledge`;
- `id` and title;
- a short excerpt from the matched text;
- a deterministic score and detail such as kind or scope;
- the direct delivery ID when the record is delivery-scoped.

Matching is case-insensitive token matching over titles, IDs, content, source metadata/latest snapshots, and knowledge content. This is intentionally simple and inspectable. The host agent decides which results are semantically relevant.

### Host access

The CLI is the supported read and write surface for this data:

- `recall` for cross-delivery search;
- `knowledge list/show` for full knowledge entries;
- `spec list/show` for specifications;
- `source list/show` for source metadata and snapshots;
- `change show` for evidence.

Hosts that can read the local Core directory may inspect knowledge and evidence files as read-only data. See [Core Synchronization](core-sync.md) for the local replica and sync model for team Cores.

## Verification evidence

Evidence is optional audit material for a change. It records what was checked without becoming a verification gate:

```bash
umbraloom change evidence add-refund-days \
  -s "Refund API tests passed" \
  --kind test \
  --command "pnpm test" \
  -u https://ci.example.test/runs/1
```

Evidence fields are `id`, `deliveryId`, `changeId`, `kind`, `summary`, `command`, `url`, `metadata`, and `createdAt`. It is stored under `evidence/<id>.yaml`. `change show` prints evidence for the change, and `change verify` continues to merge even when evidence is absent or incomplete.

The delivery must be active when evidence is recorded. Evidence can be recorded for a change that is already merged, but archived deliveries are read-only and reject new evidence.

## Delivery completion note

`delivery archive` accepts an optional note:

```bash
umbraloom delivery archive order-refunds -n "Refund requirement completed after verification."
```

The note is stored on the delivery as `archiveNote` and emitted with `delivery.archived`. It is a completion summary, not an approval or sign-off record. `delivery show` prints it.

## Boundaries

P7 does not include:

- vector or embedding search;
- automatic knowledge extraction from changes, sources, or conversations;
- background knowledge promotion;
- external source automation or connectors;
- permissions, approvals, or user management.

The user or host decides when to add knowledge, confirm it, supersede it, or record evidence. The Core stores those decisions and makes them recallable.

See [ADR 0011](adr/0011-memory-recall-evidence-and-custom-plans.md) for the design record.
