# ADR 0002: Package boundaries

- Status: accepted
- Date: 2026-12-14

## Context

The project must remain modular as it grows into Index/Core, delivery, module, host, and connector components. Packaging everything into one package would make dependency direction unclear and would make optional components harder to extract.

## Decision

P0 starts with three packages:

- `@umbraloom/engine` — deterministic primitives and, in later phases, the domain core. It must not depend on the CLI, hosts, or test utilities.
- `@umbraloom/test-kit` — test doubles and temporary-directory helpers. It may depend on the engine.
- `@umbraloom/cli` — the `umbraloom` executable and the composition root. It depends on the engine and on `commander`; test-only dependencies are declared as dev dependencies.

The CLI is the only place that composes dependencies. Commands receive a `CommandContext` through constructor-like injection instead of importing global singletons.

Later phases add module packages and host/connector packages behind explicit interfaces. The engine must not import host or platform implementations.

## Consequences

- `pnpm -r build` must respect package dependency order.
- Tests in the CLI can substitute engine dependencies with the test kit.
- Package boundaries are part of the public contribution contract and must be kept when new packages are added.
