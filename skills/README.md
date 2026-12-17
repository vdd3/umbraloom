# Umbraloom Skills

Built-in capability skills live here as ordinary skill folders. Each folder contains a `SKILL.md` with YAML frontmatter and instructions. `umbraloom host install` injects these skills into the selected host environment.

| Skill                   | Use                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------- |
| `umbraloom-core-access` | Locate and read the local Core, understand its layout, and use read-only file access plus CLI queries.  |
| `umbraloom-memory`      | Recall prior requirements, curate knowledge, inspect sources and snapshots, and review evidence.        |
| `umbraloom-delivery`    | Iterate on specifications, Changes, stage templates, basis, impact, verification, and delivery archive. |
| `umbraloom-sync`        | Refresh or push a local Core replica and merge sync conflicts in the local conflict workspace.          |

## Adding a built-in skill

Create `skills/<skill-name>/SKILL.md` with `name` and `description` frontmatter and a non-empty instruction body. The folder name must match the frontmatter `name`. No registry or TypeScript definition is required; the host integration reads the folder contents.

The host package copies this directory into its build output, and `host install` writes each `SKILL.md` into the host's skill directory. Built-in skills are currently single-file `SKILL.md` folders; additional reference files are not part of the current host injection contract.

## Lifecycle

- `umbraloom host install <host-id>` injects the built-in skills into the current project for that host.
- `umbraloom host status` lists capability skills alongside user semantic skills.
- `umbraloom host remove <host-id>` removes generated skill files that the host integration manages.
- After upgrading the CLI, run `umbraloom host install <host-id>` in each project to refresh project-local generated files. Package managers do not modify project files.

These skills are not semantic-skill modules and are not versioned through the module store. User semantic skills remain separate modules installed and pinned through the module store.

See [ADR 0016](../docs/adr/0016-skill-source-directory.md) for the source-directory and packaging decision.
