# ADR 0009: Sources, typed stage specs, project onboarding, and the MCP boundary

- Status: accepted; MCP boundary superseded by [ADR 0012](0012-remove-mcp-and-use-local-core.md); stage gate semantics superseded by [ADR 0015](0015-core-led-iteration-and-stage-templates.md)
- Date: 2026-12-16
- Related: [ADR 0005](0005-delivery-change-and-selection.md), [ADR 0007](0007-host-adapters-and-semantic-skills.md), [ADR 0008](0008-stage-workflow.md), [ADR 0010](0010-live-plan-revisions.md), [ADR 0011](0011-memory-recall-evidence-and-custom-plans.md)

## Context

Umbraloom is used by a single developer or a small team working with coding-agent hosts. The host agent already has tools, MCP servers, CLI commands, and skills for reading remote systems, editing code, and running tests. The Core must supply deterministic state and context without becoming a code generator, a model runner, an authentication proxy, or a permission system.

A requirement may start with product documents and meeting records, span several projects, and add projects after work has started. Product requirements, development system analysis, and testing analysis are all deliverables of the same requirement and need to remain versioned alongside the code-delivery stages. The earlier P2/P5 lifecycle used a per-change approval and archive step; that made internal changes look like completed requirements and did not match the intended completion boundary.

## Decision

- Treat a completed Delivery as the archived requirement. A Change is not archived. The Change lifecycle is `proposed → applied → verified → merged`.
- Remove the approval state and approval command. There is no permission or approval system in the Core. Users trigger `apply`; hosts implement; verification merges.
- Make `change verify` mark an applied change verified and immediately attempt to merge its targets into specs. A successful verification ends in `merged` and emits `change.verified` and `change.merged`. If a merge fails because of a stale `baseVersion`, the change remains `verified` and the merge can be retried without reimplementing it.
- Make `delivery archive` the only archive operation. It requires every stage to be done, every change to be merged, and no open tasks. Archived deliveries remain in the Core as completed requirements and become read-only for new changes, sources, projects, and tasks.
- Add a first-class Source record for remote links, local files, and other references. A Source carries a free-form provider, kind, locator, scope, metadata, and an access hint for hosts. Sources may be Core-, Delivery-, or Project-scoped.
- Store immutable text snapshots for sources. Each snapshot has a version, content hash, MIME type, capture time, and metadata. Content changes add a new snapshot; the Core does not claim ownership of the remote canonical document.
- Add CLI and file-based local source ingestion with on-demand import and polling watch. No provider authentication or permissions move into the Core.
- Add a minimal read-only MCP server via `umbraloom mcp` for the current project and selected delivery. It exposes delivery/stage context, source links and metadata, and source snapshot content. Writes remain CLI operations; hosts use their existing tools to fetch remote content and generate proposals.
- Extend stage definitions from a single `specKind` to `specKinds` plus `specKindMode` (`all` or `any`). The default plan uses typed `requirement`, `system-analysis`, `framework`, `implementation`, and `test-analysis`/`test-case` stages.
- Require either a test-analysis or test-case spec at the verify stage. If neither exists, the host should generate a test-analysis proposal from the requirement or system-analysis specs; the user applies it through the normal lifecycle.
- Allow projects to be added to an active Delivery at any stage. Project addition emits `delivery.project-added` and creates project-scoped onboarding tasks for required specs in the stages already reached. The delivery stage line is not reset.
- Represent onboarding work as Tasks in the Core, separate from embedded change plan tasks. Tasks are generated only; the host creates the proposal, the user applies it, and the host completes the task after verification.
- Keep team content external where required: Yuque, self-hosted Git repositories, and similar systems can remain the primary document store. The Core stores references, metadata, snapshots, and trace links.

## Consequences

- `Change` no longer has approval hashes, approval states, or an archive state. Existing Cores from earlier releases may need their change records migrated before use with this schema; this is a breaking pre-1.0 format revision.
- Verification has a deterministic side effect: on success it writes new spec versions. A failed merge is recoverable from the `verified` state.
- Stage gates now look for `merged` changes rather than `archived` changes and evaluate required spec kinds with `all`/`any` semantics.
- The delivery's main stage position is shared across its projects. Project onboarding tasks express per-project backfill without introducing a second stage state machine.
- Source snapshots can become large in file count. P6 stores text only and keeps provider authentication and synchronization outside the Core.
- The MCP surface is intentionally small and read-only. Hosts need their own tools for remote retrieval; this is a feature, not a missing integration.
- Provider-specific connectors can still be added later as modules or host tools. They should call the same source and snapshot contracts.
