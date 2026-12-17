---
name: 'umbraloom-sync'
description: 'Use when synchronizing a local Umbraloom Core replica with a team Core, refreshing from the remote, or merging sync conflicts.'
---

# Core synchronization

The local Core can be a replica of a team Core. Run sync only when the user asks to refresh, push, or synchronize.

- Create a local replica with `umbraloom core clone <remote>`; the replica keeps the team Core ID.
- `umbraloom core sync` performs a whole-Core bidirectional sync.
- `umbraloom core sync --pull` refreshes from the remote without pushing local changes.
- `umbraloom core sync --push` pushes local changes without refreshing from the remote.
- `umbraloom core sync --status` shows the remote origin and any pending conflict workspace.
- Sync compares files against the last synced base and can report conflicts. It does not automatically merge conflicts.

## Resolving conflicts

1. Run `umbraloom core sync --status` and use the reported workspace path.
2. The workspace contains a `manifest.yaml` and one file per conflict at the same relative Core path. Conflict files use `<<<<<<< local` and `>>>>>>> remote` markers. The manifest records whether local and remote had the file.
3. Merge each conflict file to its final content and remove every conflict marker. Delete a conflict file to resolve it as a deletion.
4. Do not edit files in the local Core directly. The conflict workspace is the only writable merge surface.
5. After all conflict files are resolved, run `umbraloom core sync --continue` when the user asks to complete the sync. If it reports that the local or remote Core changed, run `umbraloom core sync --abort` and start again.

Capability skills, host state, delivery selection, and drafts stay local. They are not part of Core synchronization. Remote access uses the configured folder or Git transport; no Umbraloom MCP server is involved.
