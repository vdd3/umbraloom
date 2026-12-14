# ADR 0003: Toolchain baseline

- Status: accepted
- Date: 2026-12-14

## Context

The initial plan used Node.js 20 and 22. The current toolchain requirements are stricter:

- `commander` 15 requires Node.js 22.12 or later.
- `vitest` 5 requires Node.js 22.12 or later.
- `@changesets/cli` 3 requires Node.js 22.11 or later.
- `typescript-eslint` 8 supports TypeScript versions below 6.1.0.

Node.js 20 is no longer the right baseline for a new project. Using the current stable tooling keeps the CI matrix supportable.

## Decision

- Require Node.js **22.12.0 or later**.
- Test Node.js **22** and **24** in CI.
- Use **pnpm 11.28.5** as the package manager.
- Use TypeScript **6.0.x** until `typescript-eslint` supports TypeScript 7.
- Use ESLint 10 with `typescript-eslint`, Prettier 3, tsup 9, and Vitest 5.
- Keep the build and test tool versions in the root lockfile.

## Consequences

- Contributors need Node.js 22.12+ and pnpm 11.
- TypeScript 7 upgrades must wait for `typescript-eslint` support or a deliberate migration.
- CI checks Linux, Windows, and macOS against both supported Node.js lines.
