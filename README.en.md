# Umbraloom

Umbraloom is a delivery workflow and long-lived memory tool for coding agents. It starts with product prototypes and early requirement discussions, keeps a record of meetings and documents, produces a specification for each delivery stage, and then delivers code through a framework-first workflow.

> Status: **P1 — Core, Index, and project attachment foundations are implemented**. Delivery workflows, modules, and listening capabilities are still planned for later phases.

## Documentation

- [Documentation index](docs/README.md)
- [Cores, Index, and Projects](docs/core-and-index.md)
- [Architecture decision records](docs/adr/)
- [Roadmap](ROADMAP.md)
- [中文 README](README.md)

## Examples

- [Examples](examples/README.md) (will grow with feature phases)

## Repository layout

```text
.
├── packages/
│   ├── engine/     # Core/Index, storage, and project registry
│   ├── cli/        # umbraloom command-line entry point and composition root
│   └── test-kit/   # Test doubles and temporary directory helpers
├── docs/           # Documentation and architecture decision records
├── examples/       # Examples (added in later phases)
└── .github/        # CI, release, and community templates
```

## Architecture

- **Engine**: Index/Core file models, folder storage backend, file locks, project registration, and project pointers;
- **CLI**: command registration, argument parsing, and dependency composition;
- **Test kit**: `FakeClock`, `SequentialIdGenerator`, and `createTempDirectory`;
- **Later phases**: Delivery/Change core, module system, stage workflow, semantic skills, and source connectors.

See [docs/core-and-index.md](docs/core-and-index.md) for the data formats and boundaries.

## Implemented in P1

- A local index at `$UMBRALOOM_HOME/index.yaml`, defaulting to `~/.umbraloom/index.yaml`;
- Personal and team Cores backed by the folder provider, without requiring Git;
- Creating a Core, joining an existing Core, and switching the default Core;
- Attaching a project to a Core, writing `.umbraloom/project.yaml`, and maintaining the Core-side project record;
- Project pointer lookup from any subdirectory of a project;
- Shared-directory locking with timeout errors;
- CLI commands: `init`, `core join/use/list`, `project add/remove/list`, and `doctor`.

A project pointer looks like this:

```yaml
schemaVersion: 1
coreId: personal
projectId: project-a
```

For team projects, commit `.umbraloom/project.yaml` so every checkout uses the same project ID.

## Install and run

Umbraloom is not yet published to npm. Build and run it from the repository:

```bash
pnpm install
pnpm build
node packages/cli/dist/index.js init --mode personal --name Personal
node packages/cli/dist/index.js project add
node packages/cli/dist/index.js core list
node packages/cli/dist/index.js doctor
```

Team Core example:

```bash
node packages/cli/dist/index.js init --mode team --name Acme --location /path/to/shared-core
node packages/cli/dist/index.js core join /path/to/shared-core
node packages/cli/dist/index.js project add --core acme
```

Routine checks:

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
```

## Planned

- Delivery/Change memory across sessions, versioned specifications, and a knowledge base;
- Module system, host adapters, and semantic skills;
- Stage specifications, gates, and re-entry from any stage;
- Local directory, Yuque, Feishu, DingTalk, and Tencent Meeting listeners;
- A picker for switching the active delivery inside a project.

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
