# ADR 0018: Project-level host initialization

- Status: accepted
- Date: 2026-12-22
- Related: [ADR 0017](0017-global-host-branch-binding-and-business-logic.md)

## Context

Global host installation keeps commands and skills in user-level directories. Some project-scoped Agents, subagents, or project modes do not inherit or display those user-level files. That makes Umbraloom look unavailable inside a project even though the global integration exists.

Moving everything back to project-level installation would lose the one-install-per-machine model and make every repository carry a separate install state. The project still needs a complete, discoverable host surface when an Agent only looks at project-level files.

## Decision

- Keep global installation as the canonical host integration.
- Add an explicit project-level full mirror:
  - `umbraloom host init <host-id>` copies the complete workflow command/skill set and capability skills into the project-level host directories.
  - `umbraloom host init --all` does this for every host installed globally.
  - `umbraloom init --host <host-id>` is a convenience option that initializes a Core and the project-level host content together.
- Require the requested host to be installed globally. If it is missing, exit with guidance and the exact `umbraloom host install <host-id>` command instead of silently installing it.
- Target the attached project root when inside a project; otherwise use the current directory.
- Extend host adapters with project-level directory metadata. Most project paths match user-level relative paths; hosts such as Windsurf, OpenCode, and GitHub Copilot CLI use distinct project paths.
- Track project-level managed directories in `<project>/.umbraloom/hosts/<host-id>.yaml`. Project state is separate from `$UMBRALOOM_HOME/hosts`.
- Preserve the existing managed-path rules: refresh paths owned by this host, and refuse to overwrite unmanaged paths.
- Keep project-level copy as a full mirror, not a single guide stub, so project-scoped Agents see the same workflow commands and capability skills as the global integration.

## Consequences

- Projects can carry generated host files and a small project-level state file; these can be committed when a team wants shared project-level discoverability.
- The project-level mirror can become stale relative to the global installation until `host init` is rerun; refresh uses the current CLI's built-in definitions.
- The global installation remains the prerequisite and the canonical source for new project copies.
- Project-level initialization does not change branch-bound Delivery selection or Core data.
- IDE extension hosts and remote cloud Agents remain out of scope for this mechanism.
