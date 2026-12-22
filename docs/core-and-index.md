# Cores, Index, and Projects

English | [简体中文](core-and-index.zh-CN.md)

Umbraloom separates **where data lives** from **which data belongs to which unit of work**.

- **Index**: a per-user locator. It maps Core IDs to local folders.
- **Core**: a directory containing a Core manifest and its project registry. A Core is either `personal` or `team`.
- **Project pointer**: a small file inside a project checkout that connects that checkout to a Core and a project ID.

No Git repository is required for any of these. The folder backend is the only backend implemented in P1. A project from this release onward can be a project in the Umbraloom sense without being a Git repository.

## Index

The local index lives at:

```text
$UMBRALOOM_HOME/index.yaml
```

When `UMBRALOOM_HOME` is not set, the directory defaults to `~/.umbraloom`. The index is machine-local and is not shared with a team. It contains only locator entries; Core names and modes are read from each Core's manifest.

Example:

```yaml
schemaVersion: 1
defaultCoreId: personal
cores:
  - id: personal
    backend: folder
    location: C:/Users/you/.umbraloom/cores/personal
  - id: acme
    backend: folder
    location: //fileserver/umbraloom/acme
```

Removing or losing the index does not remove Core data. See [Recovery](#recovery) below.

## Core

A Core is a directory at the location registered in the index. Its layout is:

```text
<core>/
  core.yaml
  projects/
    <project-id>/
      project.yaml
  deliveries/
    <delivery-id>/
      delivery.yaml
      workflow.yaml              # optional custom stage template
  sources/
    <source-id>/
      source.yaml
      v0001.yaml
  specs/
    <spec-id>/
      meta.yaml
      v0001.yaml
  changes/
    <change-id>/change.yaml
  tasks/
    <task-id>/task.yaml
  evidence/
    <evidence-id>.yaml
  events/event-log.jsonl
  traces/links.jsonl
  knowledge/
    <entry-id>.yaml
  .locks/
```

The delivery, spec, change, source, task, evidence, event, trace, and knowledge directories hold the shared delivery records. See [Deliveries, Specs, and Changes](delivery-and-change.md), [Core-Led Iteration and Stage Templates](core-led-iteration.md), [Sources](sources.md), [Knowledge, Recall, and Evidence](memory-and-recall.md), and [Project Onboarding and Delivery Archive](project-onboarding.md) for their formats and lifecycle.

`core.yaml`:

```yaml
schemaVersion: 1
id: personal
name: Personal
type: personal
createdAt: '2026-02-03T04:05:06.000Z'
```

- `type` is `personal` or `team`.
- A personal Core defaults to `<UMBRALOOM_HOME>/cores/<id>` when created with `umbraloom init`.
- A team Core requires an explicit shared `-l/--location`.
- The Core does not store local checkout paths. Those belong to the local index and the project pointer, so a team Core can be shared by machines with different folder layouts.

## Project pointer

A project is attached to a Core through `.umbraloom/project.yaml` in the project root:

```yaml
schemaVersion: 1
coreId: personal
projectId: project-a
```

The pointer and the project ID in the Core are the durable link. For team projects, commit the pointer so other checkouts use the same project ID. The Core record is stored at `projects/<project-id>/project.yaml`:

```yaml
schemaVersion: 1
id: project-a
name: project-a
createdAt: '2026-02-03T04:05:06.000Z'
```

Project lookup searches the current directory and its parents for the nearest `.umbraloom/project.yaml`. Running a command from a subdirectory of an attached project therefore resolves to the same project.

`umbraloom project remove` removes the local pointer. The Core project record is kept, because it may be referenced by other checkouts and future delivery records.

## Commands

From a built checkout, use `node packages/cli/dist/index.js` in place of `umbraloom`.

```bash
# Personal Core (default location under UMBRALOOM_HOME)
umbraloom init -p

# Team Core in a shared directory
umbraloom init -t -n Acme -l /path/to/shared-core

# Another machine joins the same team Core directly
umbraloom core join /path/to/shared-core

# Or keep a local replica of the team Core for explicit whole-Core sync
umbraloom core clone /path/to/shared-core
umbraloom core clone git@github.com:example/team-core.git --transport git
umbraloom core sync
umbraloom core sync --pull
umbraloom core sync --status

# Switch the default Core
umbraloom core use acme

# Attach the current project to the default Core, or to a specific Core
umbraloom project add
umbraloom project add --core acme
umbraloom project add -c acme -i backend -n "Order backend"

# Inspect state and detach a pointer
umbraloom core list
umbraloom core path
umbraloom project list
umbraloom project remove
umbraloom doctor
```

`core path` prints the local directory of the Core associated with the current project. Hosts can use that path with their file tools to read local Core records read-only; the CLI remains the write surface. The installed `umbraloom-core-access` capability skill explains the layout and boundaries.

`core clone` creates a local replica with the same logical Core ID. `core sync` keeps it synchronized with a shared-directory or Git remote; see [Core Synchronization](core-sync.md) for the three-way model and conflict workflow.

## IDs

IDs are lowercase slugs: lowercase letters, digits, and hyphens, starting with a letter or digit, up to 64 characters.

- Core IDs are derived from the Core name, or supplied with `--id`. A derived Core ID that collides is an error; choose another name or `--id`.
- Project IDs are derived from the project name, or supplied with `--id`. A derived project ID that collides gets a numeric suffix (`project-2`, `project-3`, ...). An explicit `--id` that collides is an error.
- Non-Latin names fall back to `personal`, `team`, or `project`; use `--id` when a readable ID matters.

## Locking

The folder backend uses short-lived lock files under `.locks/` in the local index directory and in each Core directory. Operations that modify the project registry wait for other writers and fail with a timeout when the lock cannot be acquired. Locks are released when the operation finishes.

A process that is killed while holding a lock can leave a lock file behind. Only remove a stale lock after confirming that no Umbraloom command is using that Core.

## Recovery

If the local index is lost, Core data and project pointers remain intact. Re-register known Cores with:

```bash
umbraloom core join <core-location>
```

Then set a default with `umbraloom core use <core-id-or-name>` if needed. Project pointers do not contain machine-specific locations, so they start working again as soon as the Core is joined and the project still exists in that Core.

If a Core location is missing or inaccessible, commands report the affected Core and location. Check the path, re-join it, or fix the index entry.
