# ADR 0016: Skill source directories and host injection

- Status: accepted; user-level host injection and semantic-skill removal are superseded by [ADR 0017](0017-global-host-branch-binding-and-business-logic.md)
- Date: 2026-12-17
- Related: [ADR 0013](0013-local-core-access-and-capability-skills.md), [ADR 0014](0014-local-core-replica-and-sync.md)

## Context

Built-in capability skills were embedded as TypeScript strings in `@umbraloom/hosts`. That made them difficult to inspect as a set, required a code change to edit or add a skill, and did not follow the ordinary `SKILL.md` folder format used by host ecosystems. The project needs a visible, file-based skill source while retaining the existing host injection mechanism.

## Decision

- Store built-in capability skills at the repository root as ordinary skill folders:
  ```text
  skills/
    umbraloom-core-access/SKILL.md
    umbraloom-memory/SKILL.md
    umbraloom-delivery/SKILL.md
    umbraloom-sync/SKILL.md
  ```
- Each `SKILL.md` contains YAML frontmatter (`name`, `description`) and the instruction body. The folder name must match `name`.
- `@umbraloom/hosts` loads the files at runtime for source and test execution. Its build copies `skills/` into `dist/skills` so the published package is self-contained.
- Host adapters continue to inject the loaded skills into project-local host skill directories. `host install` and `host status` keep their existing behavior.
- Add `umbraloom host skills` to list the built-in skill set without requiring a project.
- Keep workflow command prompts generated from `HOST_COMMANDS`; this decision covers built-in capability skills only.
- Do not introduce a skill registry or a new module store type. User semantic skills remain module-store packages with delivery pins.

## Consequences

- The available built-in skills are visible in the repository and in the CLI.
- Editing a skill requires editing Markdown, not TypeScript.
- The build script copies `skills/` into `dist/skills`; the release workflow runs the build before publishing, so the published host package remains self-contained.
- Host-specific skill frontmatter remains normalized by the existing adapter renderers.
- New host command surfaces still require a code change; new capability skill folders do not.
