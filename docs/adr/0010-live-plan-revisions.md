# ADR 0010: Live task plans and mid-flight change revisions

- Status: accepted; MCP context portion superseded by [ADR 0012](0012-remove-mcp-and-use-local-core.md); stage gate references superseded by [ADR 0015](0015-core-led-iteration-and-stage-templates.md)
- Date: 2026-12-16
- Related: [ADR 0005](0005-delivery-change-and-selection.md), [ADR 0007](0007-host-adapters-and-semantic-skills.md), [ADR 0008](0008-stage-workflow.md), [ADR 0009](0009-sources-projects-and-mcp.md), [ADR 0011](0011-memory-recall-evidence-and-custom-plans.md)

## Context

A coding-agent host needs a task plan for implementation, not just a list of specification targets. The plan should be derived from the specification, visible across sessions, and tied to the specs it implements. At the same time, a user may notice an omission or prefer a different approach while implementation is in flight. Treating full plan coverage or task completion as a hard verification gate would trap the user in a stale plan.

[OpenSpec's workflow](https://github.com/Fission-AI/OpenSpec/blob/main/docs/editing-changes.md) provides a useful reference: proposal, spec, design, and task artifacts are live Markdown files; users can edit them or ask the agent to revise them at any time; tasks are a living checklist; verification reports gaps without blocking archive. The project treats the plan as intent under active refinement, not as a signed contract.

## Decision

- Treat `Change.tasks` as the implementation plan for that Change. Keep project-level onboarding `Task` records separate; they represent missing project specifications, not code execution for one change.
- A task references one or more `specIds`, may belong to a project, has a status (`todo`, `doing`, `done`), and can carry evidence.
- Add `change revise <change-id> --file <revision.yaml>` for active changes. A revision may replace `title`, `description`, `targets`, or `tasks`; omitted fields stay unchanged. The change remains in its current lifecycle state.
- Allow revisions while the change is `proposed`, `applied`, or `verified`. Reject revisions after the change is `merged`; follow-up work uses a new change.
- Emit `change.revised` events. Do not add a new lifecycle status or require re-applying a revised change.
- Report plan diagnostics from `change show`, the MCP context, and `change verify`: target specs not referenced by tasks, remaining tasks, and task counts. These diagnostics are advisory and never block verification or stage gates.
- Keep hard gates for structural correctness: target scope, duplicate task IDs, `baseVersion` checks, and merge conflicts.
- Expose the plan and diagnostics through the read-only MCP context, and add `umbraloom_get_spec` so a host can read specification content before splitting it into tasks.
- Add a host `revise` command that turns user feedback into a revision file and confirms the concrete revision before it is written. The host uses its own tools for implementation and updates task status/evidence through revisions.
- Add the same guidance to `apply`: after applying, the host derives or refines spec-referenced tasks; the plan may remain incomplete if the user accepts it.

## Consequences

- The plan is reusable across sessions and visible to the user, but plan completeness is not a second approval system.
- User feedback has a direct path into the existing change instead of forcing a new change for every adjustment. After merge, history remains immutable and new work goes into a new change.
- The Core can compute deterministic diagnostics such as spec coverage and task completion, but it does not judge semantic correctness or whether a task list is "good".
- The host and user remain responsible for deciding when a plan is adequate and when verification should run.
- More host surfaces are generated (`revise`) and the MCP context becomes slightly larger. The Core remains read-only over MCP; revisions remain explicit CLI writes.
