# ADR 0004: Index, Core, and project pointer storage

- Status: accepted
- Date: 2026-12-14

## Context

P1 introduces personal and team Cores, a local Index that locates them, and project attachment. The design must work without Git, keep shared team data portable across machines, and avoid storing machine-specific paths in shared content.

## Decision

- Store the local Index at `$UMBRALOOM_HOME/index.yaml`; default `UMBRALOOM_HOME` to `~/.umbraloom`.
- An Index entry contains only `id`, `backend`, and `location`, plus a top-level default Core ID. Core names and modes are read from each Core manifest.
- A Core is a folder with `core.yaml` and a `projects/` registry. Its manifest contains `schemaVersion`, `id`, `name`, `type`, and `createdAt`.
- A project pointer lives at `<project>/.umbraloom/project.yaml` and contains only `schemaVersion`, `coreId`, and `projectId`. It is suitable for committing. Lookup walks up parent directories.
- Core project records live at `projects/<project-id>/project.yaml` and do not include local checkout paths.
- IDs are lowercase slugs. Explicit ID collisions are errors. Derived project ID collisions receive a numeric suffix; derived Core ID collisions require an explicit name or ID.
- Use a `folder` backend in P1. `StorageProvider` and `LockManager` interfaces isolate this choice for future backends.
- Use short-lived lock files under `.locks/` directories. No Git is involved.
- `project remove` detaches the local pointer and keeps the Core project record. A future phase must decide when removing an unreferenced record is safe.
- Recovering a lost Index is an explicit operation: `umbraloom core join <location>`, followed by `umbraloom core use` if the default is needed.

## Consequences

- Team members may join the same Core with different local checkout layouts.
- The Index is rebuildable from known Core locations; losing it does not lose delivery data.
- The Core does not know where checkouts are, so listing project checkouts requires local state in a future phase.
- Locks rely on exclusive file creation in the shared folder. A silently stale lock can cause a timeout until the lock file is checked.
