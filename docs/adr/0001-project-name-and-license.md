# ADR 0001: Project name, license, and repository conventions

- Status: accepted
- Date: 2026-12-14

## Context

The working name **Umbra** is already used by existing coding agents and CLIs, including `@dastbal/umbra` and `Black-Rainbow-Labs/umbra`. Using the same name would create confusion in package registries, command names, and search results.

The project should be open source and follow the repository conventions of the owner's existing project, dyna-guard, while applying stricter open-source governance.

## Decision

- Use **Umbraloom** as the project, repository, and CLI name (command: `umbraloom`).
- Use package names in the `@umbraloom` scope where a scope is appropriate.
- Adopt the **Apache License 2.0**.
- Use a bilingual README (`README.md` in Chinese and `README.en.md` in English), with English as the primary language for code, issues, and detailed documentation.
- Use a GitHub-first repository workflow with Changesets, Conventional Commits, DCO sign-off, cross-platform CI, and community files.
- Follow the structure of dyna-guard's open-source content (bilingual README, project structure, architecture, features, install, usage, contribution, license, contact) and of its release workflow, adapted to the Node.js/npm ecosystem.
- Record third-party inspiration and attribution in `THIRD_PARTY_NOTICES.md`.

## Consequences

- Initial npm package names and repository URLs use `@umbraloom/*` and `https://github.com/vdd3/umbraloom`.
- The `@umbraloom` npm scope and the GitHub/Gitee repositories must be created before the first public release.
- Trademark and domain clearance for Umbraloom remains a pre-release task.
- The project can be renamed by changing package metadata, CLI branding, and documentation before the first public release; no data-format compatibility is committed yet.
