# Core-Led Iteration and Stage Templates

English | [简体中文](core-led-iteration.zh-CN.md)

Umbraloom is a requirement delivery tool for AI agents. It treats Core content as the basis for a living requirement. Specifications are versioned artifacts derived from that basis; they can be revised at any time through Changes. We call this Core + Spec delivery model Structured Delivery Management (SDM). A stage is a template that recommends document kinds and an order of attention, not a state machine.

## Model

```text
Core basis
  sources / snapshots, knowledge, evidence, constraints
        │ basis references
        ▼
Specification graph
  requirement → system-analysis → framework → implementation
                    ↘ test-analysis → test-case
        │ Change lifecycle
        ▼
Versioned specs and impact
```

- Sources, knowledge, and evidence are Core facts. They are not invalidated by moving between stages.
- A specification version is an artifact. It records which Core facts and upstream specification versions it was derived from.
- A Change is one iteration. It can update the requirement, a design document, tests, or several of them at once, at any point.
- Merging a Change creates new specification versions. The engine then reports affected downstream specifications.
- The engine does not rewrite specification content semantically. The host agent updates affected documents through a new Change.

## Stage templates

The default template contains:

| Stage             | Recommended kinds            | Mode  |
| ----------------- | ---------------------------- | ----- |
| `requirements`    | `requirement`                | `all` |
| `system-analysis` | `system-analysis`            | `all` |
| `framework`       | `framework`                  | `all` |
| `fill`            | `implementation`             | `all` |
| `verify`          | `test-analysis`, `test-case` | `any` |

The template describes recommended specification kinds. It has no statuses, no active stage, and no progression. `framework` still precedes `fill` as default guidance, but the engine does not block a Change because of it.

A custom stage template can be set at any time for an active delivery:

```bash
umbraloom stage plan show
umbraloom stage plan set order-refunds -f plan.yaml
```

An older `deliveries/<id>/workflow.yaml` file with stage statuses is still readable. Its status fields are ignored and treated as a template; the next template write uses schema version 3. Stage completion events from older Cores remain in their event logs as history.

## Specification basis

A Change target can declare `basis` references:

```yaml
targets:
  - action: add
    specId: req-refunds
    title: Refund requirements
    kind: requirement
    scope:
      type: delivery
      deliveryId: order-refunds
    content: Customers can request a refund within 30 days.
    basis:
      - type: source
        id: refund-brief
      - type: knowledge
        id: kn-refund-policy
      - type: evidence
        id: evd-test-run
```

Supported reference types are `spec`, `source`, `knowledge`, and `evidence`.

At verification, the engine resolves each reference to a concrete pin:

- `spec`: the current specification version, or the projected version when another target in the same Change updates that specification;
- `source`: the current source snapshot version;
- `knowledge`: the current knowledge revision;
- `evidence`: the current evidence revision.

A specification update that omits `basis` keeps the previous version's basis; an explicit empty list clears it. A specification cannot use itself as its own basis.

The pins are stored in the version record under `specs/<id>/vNNNN.yaml`:

```yaml
basis:
  - type: spec
    id: req-refunds
    version: 2
  - type: source
    id: refund-brief
    version: 1
  - type: knowledge
    id: kn-refund-policy
    revision: <content revision>
```

Specifications created before this model have an empty basis. References can be added by a later Change.

## Staleness and impact

`umbraloom spec show <spec-id>` reports the selected version's basis and whether each reference is current.

`umbraloom spec stale [--delivery <id>]` lists specifications whose basis has moved since the current specification version was created. Reasons identify the changed source snapshot, knowledge entry, evidence, or upstream specification.

`umbraloom spec impact <spec-id>` lists current specifications that depend on that specification. Direct dependents come first, followed by transitive dependents with their path. Impact follows current specification versions; cycles are tolerated during traversal.

Staleness is advisory:

- `change verify` prints stale specifications after a merge;
- a Delivery can still be archived with stale specifications;
- there is no stage gate, no forced re-entry, and no required propagation.

The host agent is expected to inspect stale and impacted specifications, regenerate the affected content from the current Core basis, and record the update as a Change. The engine never invents design or test content.

## Commands

```bash
# Inspect the template and matching specs
umbraloom stage list
umbraloom stage show requirements
umbraloom stage plan show
umbraloom stage plan set order-refunds -f plan.yaml

# Inspect basis and propagation
umbraloom spec show req-refunds
umbraloom spec stale --delivery order-refunds
umbraloom spec impact req-refunds

# Iterate
umbraloom change create -f change.yaml
umbraloom change apply <change-id>
umbraloom change revise <change-id> -f revision.yaml
umbraloom change verify <change-id>
```

`stage next` and `stage reopen` are removed. An active Change does not block stage template changes, and requirements can be revised while implementation is in progress. The Change lifecycle remains `proposed → applied → verified → merged`.

## Archive

`umbraloom delivery archive` is still the terminal completion action. It requires every Change in the delivery to be merged and no open tasks. Stale specifications are reported but do not block archive. The archived Delivery remains read-only memory in the Core.

## Host behavior

The `umbraloom-delivery` capability skill and generated host prompts:

- treat stage templates as guidance;
- allow Changes at any time;
- ask for `basis` references when drafting Changes;
- query `spec stale` and `spec impact` after verification;
- archive without requiring stages to be done.

See [ADR 0015](adr/0015-core-led-iteration-and-stage-templates.md) for the decision and [Host Adapters and Global Capability Skills](hosts-and-skills.md) for generated host surfaces.
