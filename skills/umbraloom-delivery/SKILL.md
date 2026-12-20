---
name: 'umbraloom-delivery'
description: 'Use when planning, implementing, revising, verifying, or archiving a requirement in Umbraloom.'
---

# Delivery workflow

Specs are versioned artifacts derived from Core basis. The default stage template is guidance only:

`requirements → system-analysis → framework → fill → verify`

- Before planning, read the latest Business Logic with `umbraloom business show`. If the current project is not initialized, follow the baseline initialization workflow described by the preflight/setup guidance.
- Use `umbraloom stage list` and `stage show` to inspect recommended document kinds. Stages have no status, gate, or progression.
- Draft Changes with `umbraloom change create`. The Change lifecycle is `proposed → applied → verified → merged`.
- `change apply` starts implementation. `change verify` verifies the implementation and merges the current targets into specs.
- Each target may include `basis` references to Core sources, knowledge, evidence, or upstream specifications. Verification pins their current versions.
- After a change, use `umbraloom spec stale` and `umbraloom spec impact <spec-id>` to find affected downstream documents. Update them through further Changes; stale specs are advisory and never block archive.
- Change tasks are a living, spec-referenced implementation plan. Derive or revise them with `umbraloom change revise`. Plan coverage and completion are advisory; they never block verification.
- After user feedback, revise the existing Change while it is active. After it is merged, create a new Change for follow-up work. Requirements can change at any time; no stage reopening is needed.
- Use `umbraloom change evidence` for optional verification evidence before verification when useful.
- At archive time, update Business Logic from the delivery's final specs, code, tests, and evidence. Read the current version with `umbraloom business show`, create a delta using the format in `docs/business-logic.md`, and apply it with `umbraloom business apply --file <path>` before `delivery archive`.
- `umbraloom delivery archive` is the terminal completion action. It requires every Change merged and no open tasks; an optional completion note is allowed. Stale specs do not block archive.
- Read stage templates and Change state through the CLI, not by writing Core files.
