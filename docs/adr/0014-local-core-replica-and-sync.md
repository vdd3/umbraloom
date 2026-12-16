# ADR 0014: Local Core replicas and whole-Core synchronization

- Status: accepted
- Date: 2026-12-16
- Related: [ADR 0012](0012-remove-mcp-and-use-local-core.md), [ADR 0013](0013-local-core-access-and-capability-skills.md)

## Context

A team Core needs to be usable from developer machines while preserving the local-first, folder-based Core model. The earlier direct shared-directory model provides one authoritative folder, but it couples local work to a shared filesystem and does not give developers an explicit refresh/push workflow or a host-assisted conflict process. Umbraloom no longer exposes its own MCP server, so any remote access and conflict handling must use local files, the CLI, and the host's own tools.

The desired behavior is:

- a local Core can be a replica of a team Core with the same logical Core ID;
- synchronization is whole-Core and explicit, not a background daemon;
- both a shared directory and a Git repository can act as the remote;
- locally created records are ordinary Core records and can be pushed later;
- conflicts are detected by the CLI but merged by the host agent;
- local-only state never enters the shared Core.

## Decision

- Add `umbraloom core clone <remote>` to create a local replica. The replica keeps the remote Core's ID and registers at `$UMBRALOOM_HOME/cores/<core-id>` unless `--path` is supplied.
- Store sync state under `$UMBRALOOM_HOME/sync/<core-id>/`, outside the Core. The state records the remote origin, the base file-hash manifest, and a pending conflict.
- Implement file-level three-way sync:
  - a file changed on one side is copied to the other;
  - a file changed to the same content on both sides is not a conflict;
  - the append-only event and trace logs are merged by record ID;
  - other divergent changes become conflicts and are not auto-merged.
- Keep all Core records syncable. Exclude process-local and transport-local directories: `.locks/`, `.git/`, and anything outside the Core such as the local index, delivery selection, module store, host state, drafts, and sync workspace.
- Implement two transports behind one interface:
  - folder: read and write the shared Core directory directly;
  - Git: keep a local cache clone, fetch and reset it on read, and commit and push changes on write. Git remote access uses the user's Git configuration and credentials.
- Materialize conflicts under `$UMBRALOOM_HOME/sync/<core-id>/conflicts/<sync-id>/`:
  - `manifest.yaml` records paths and whether base/local/remote had each file;
  - each conflict file mirrors its Core path and contains local/remote conflict markers;
  - deleting a conflict file resolves it as a deletion;
  - `core sync --continue` validates that local/remote did not change, checks for remaining markers, applies the result, and removes the workspace;
  - `core sync --abort` removes the pending workspace without applying changes.
- Provide `core sync` (bidirectional), `--pull`, `--push`, and `--status`. Directional mode advances the base to the non-pushed side so unsynced local or remote changes remain visible for a later sync.
- Add an `umbraloom-sync` built-in capability skill. It directs the host agent to the conflict workspace and forbids direct local Core edits as a conflict-resolution mechanism.
- Do not introduce a remote sync daemon, semantic record merge, or automatic background synchronization.

## Consequences

- Team members can work locally and choose when to refresh or push. The same logical Core ID remains the identity across replicas.
- Git transport gets normal push conflict rejection and authentication; folder transport remains a simpler shared-directory option.
- Folder transport relies on serialized writers. Git transport rejects non-fast-forward pushes; a failed sync must be retried after a refresh.
- File-level merge preserves the framework boundary: resolution semantics depend on the host agent, while Core validation and writes stay in the CLI.
- Conflict resolution requires the host to remove all markers. `--continue` rejects unresolved files.
- A local index can contain only one registration per logical Core ID, so cloning into an index that already registers that ID is rejected.
- The default Git branch is the sync branch. Using a specific branch is not part of this decision.
