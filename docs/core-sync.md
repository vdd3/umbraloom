# Core Synchronization

English | [简体中文](core-sync.zh-CN.md)

A local Core can be a replica of a team Core. The replica uses the same logical Core ID; it is not a second Core and does not have a separate identity. Sync is explicit, whole-Core, and based on the last successfully synchronized state.

The host agent never connects to the remote Core directly. It uses the `umbraloom` CLI and the `umbraloom-sync` capability skill.

## Commands

```bash
# Create a local replica in $UMBRALOOM_HOME/cores/<core-id>
umbraloom core clone /path/to/team-core

# Use a local bare Git repository or a Git URL as the remote
umbraloom core clone /path/to/team-core.git --transport git
umbraloom core clone git@github.com:example/team-core.git --transport git

# Whole-Core bidirectional sync
umbraloom core sync

# Refresh only, or push only
umbraloom core sync --pull
umbraloom core sync --push

# Inspect the origin and pending conflict workspace
umbraloom core sync --status

# Finish or discard a pending conflict
umbraloom core sync --continue
umbraloom core sync --abort
```

`core clone` accepts `--path <path>` to choose the local replica directory. A Core ID can only be registered once in a local index; clone into a fresh local index if the ID is already registered. `--transport` is inferred from URLs, `git@` locations, and `.git` paths; use it explicitly for a local Git working tree whose path does not end in `.git`.

## What is synchronized

Sync covers the whole Core folder:

- `core.yaml`
- projects, deliveries, specs, changes, sources and snapshots, tasks, evidence, and knowledge
- event and trace logs

It excludes local-only transport and process state:

- `.locks/`
- `.git/`
- the local index, project pointers, delivery selection, module store, host state, drafts, and sync state and workspaces

All local Core records can be pushed. There is no permanent "local only" marker. A record created locally is local until the first sync pushes it.

## Three-way model

Sync stores a base manifest of file hashes in `$UMBRALOOM_HOME/sync/<core-id>/state.yaml`. Each sync compares the base with the current local and remote snapshots:

- one side changed a file: copy that side's version to the other side;
- both sides changed a file to the same content: no conflict;
- the append-only event and trace logs changed on both sides: merge them by record ID;
- both sides changed a file differently: report a conflict and do not apply that sync.

The merge is file-level. It deliberately does not interpret specification or knowledge data semantically; that is the host agent's job in a conflict workspace.

`--pull` applies only remote changes and advances the base to the remote snapshot, so local changes remain pending for a later push. `--push` applies only local changes and advances the base to the local snapshot, so remote changes remain pending for a later pull. A full sync advances the base to the merged snapshot.

## Conflict workspace

When sync reports conflicts, it creates a local workspace under:

```text
$UMBRALOOM_HOME/sync/<core-id>/conflicts/<sync-id>/
```

The workspace contains:

- `manifest.yaml`, listing every conflicting path and whether base, local, and remote had that file;
- one conflict file at the same relative Core path.

Conflict files use markers:

```text
<<<<<<< local
local content
=======
remote content
>>>>>>> remote
```

Resolve each file by leaving the final content without markers. Delete a conflict file to resolve it as a deletion. Do not edit the local Core files directly.

`core sync --continue` checks that the local and remote Cores did not change since the conflict was created, validates that no markers remain, applies the resolved files, and removes the workspace. `core sync --abort` removes the workspace without applying anything. Use `core sync --status` to find the workspace. A conflict opened by a directional sync remembers `--pull` or `--push`; `--continue` follows the same direction.

## Transports

The remote origin is stored in the sync state.

### Folder

A shared directory containing the Core files. Reads and writes use that directory directly. The folder may itself be a Git working tree, but `--transport folder` treats it as a plain directory.

Folder transport relies on serialized writers; avoid running two syncs against the same shared Core at the same time.

### Git

A Git repository whose default branch contains the Core at its root. Umbraloom keeps a local cache clone under `$UMBRALOOM_HOME/sync/git/`, fetches and resets that cache on read, and commits and pushes changes on write. Sync commits use the automated identity `Umbraloom <umbraloom@localhost>`. Git configuration and credentials handle remote access.

Use a bare repository or a hosted Git repository. A non-bare repository whose current branch is checked out will normally reject pushes.

Git pushes fail rather than overwrite a non-fast-forward remote update. Run sync again after resolving the remote change.

## Host resolution

The `umbraloom-sync` capability skill is installed with every host integration. It tells the host to use `core sync --status` to find the workspace, merge only the conflict files, and run `--continue` after the user asks to complete the sync. The host never writes the local Core directly.
