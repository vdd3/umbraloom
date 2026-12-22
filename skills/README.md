# Umbraloom Skills

English | [简体中文](README.zh-CN.md)

Built-in capability skills live here as ordinary skill folders. Each folder contains a `SKILL.md` with YAML frontmatter and instructions. `umbraloom host install` injects these skills into the user-level host directories, and `umbraloom host init` copies them into project-level host directories for project-scoped Agents.

| Skill                   | Use                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `umbraloom-guide`       | Entry point for direct-use Agents: the setup, branch, Business Logic, Change, and archive sequence.                           |
| `umbraloom-preflight`   | Check the current Core, project, Git branch, branch-bound Delivery, and latest business logic before any Umbraloom operation. |
| `umbraloom-core-access` | Locate and read the local Core, understand its layout, and use read-only file access plus CLI queries.                        |
| `umbraloom-memory`      | Recall prior requirements, curate knowledge, inspect sources and snapshots, and review evidence.                              |
| `umbraloom-delivery`    | Iterate on specifications, Changes, stage templates, basis, impact, verification, and delivery archive.                       |
| `umbraloom-sync`        | Refresh or push a local Core replica and merge sync conflicts in the local conflict workspace.                                |

## Adding a built-in skill

Create `skills/<skill-name>/SKILL.md` with `name` and `description` frontmatter and a non-empty instruction body. The folder name must match the frontmatter `name`. No registry or TypeScript definition is required; the host integration reads the folder contents.

The host package copies this directory into its build output, and `host install` writes each `SKILL.md` into the host's skill directory. Built-in skills are currently single-file `SKILL.md` folders; additional reference files are not part of the current host injection contract.

## Lifecycle

- `umbraloom host install <host-id>` injects the built-in skills into the user-level host directories.
- `umbraloom host init <host-id>` or `umbraloom host init --all` copies the full skill and workflow set into project-level host directories for globally installed hosts.
- `umbraloom host status` lists the globally installed capability skills.
- `umbraloom host remove <host-id>` removes globally generated skill files that the host integration manages.
- After upgrading the CLI, run `umbraloom host install <host-id>` once to refresh the user-level generated files.

These skills are built-in capability skills and are not versioned through the module store.

See [ADR 0016](../docs/adr/0016-skill-source-directory.md) for the source-directory and packaging decision.
