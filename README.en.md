# Umbraloom

Umbraloom is a delivery workflow and long-lived memory tool for coding agents. It starts with product prototypes and early requirement discussions, keeps a record of meetings and documents, produces a specification for each delivery stage, and then delivers code through a framework-first workflow.

> Status: **P0 engineering scaffold**. This repository currently contains the engineering skeleton, CLI entry point, test foundations, and open-source infrastructure. Product capabilities begin in P1.

## Documentation

- [Documentation index](docs/README.md)
- [Architecture decision records](docs/adr/)
- [Roadmap](ROADMAP.md)
- [中文 README](README.md)

## Examples

- [Examples](examples/README.md) (will grow with feature phases)

## Repository layout

```text
.
├── packages/
│   ├── engine/     # Deterministic core capabilities (filled in later phases)
│   ├── cli/        # umbraloom command-line entry point and composition root
│   └── test-kit/   # Test doubles and temporary directory helpers
├── docs/           # Documentation and architecture decision records
├── examples/       # Examples (added in later phases)
└── .github/        # CI, release, and community templates
```

## Architecture

P0 establishes the package boundaries and dependency direction:

- **Engine**: deterministic logic, state, validation, and persistence;
- **CLI**: command registration and dependency composition, without domain state;
- **Test kit**: `FakeClock`, `SequentialIdGenerator`, and `createTempDirectory`;
- **Later phases**: Index, Core/Mode, Delivery/Project, module system, stage workflow, semantic skills, and source connectors.

The design is documented in `docs/adr/` and in each phase's documentation.

## Planned capabilities

- Long-lived delivery memory across sessions and projects;
- Personal and team cores located through a local index;
- An OpenSpec-style `propose → apply → archive` change workflow;
- Stage specifications, gates, and re-entry from any stage;
- A framework-first code delivery process;
- Pluggable semantic skills, workflows, and source connectors;
- Usage directly from hosts such as Claude Code and Codex.

## Install and run

Umbraloom is not yet published to npm. To verify the repository at P0:

```bash
pnpm install
pnpm build
node packages/cli/dist/index.js --help
```

Routine checks:

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
```

## Extension development

The module system, semantic skills, and connectors will arrive in later phases. Their public contracts and developer guides will be added under `docs/` as they land.

## Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md). Also review [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [SECURITY.md](SECURITY.md), and [SUPPORT.md](SUPPORT.md).

## License

[Apache License 2.0](LICENSE)

## Contact

- GitHub Issues: <https://github.com/vdd3/umbraloom/issues>
- Architecture discussions and proposals: open an issue or pull request

## Acknowledgements

- [OpenSpec](https://github.com/Fission-AI/OpenSpec) for inspiration on the spec-driven change workflow;
- [dyna-guard](https://github.com/vdd3/dyna-guard) for the open-source repository structure and bilingual README reference.
