# Umbraloom

Umbraloom is a delivery workflow and long-lived memory tool for coding agents. It starts with product prototypes and early requirement discussions, keeps a record of meetings and documents, produces a specification for each delivery stage, and then delivers code through a framework-first workflow.

> Status: **P3 — the local module system, capability inventory, and delivery module version pinning are implemented**. Host adapters, the stage workflow, listening, and external connectors remain planned.

## Documentation

- [Documentation index](docs/README.md)
- [Cores, Index, and Projects](docs/core-and-index.md)
- [Deliveries, Specs, and Changes](docs/delivery-and-change.md)
- [Modules, Capabilities, and Version Pinning](docs/modules.md)
- [Architecture decision records](docs/adr/)
- [Roadmap](ROADMAP.md)
- [中文 README](README.md)

## Examples

- [Examples](examples/README.md) (will grow with feature phases)

## Repository layout

```text
.
├── packages/
│   ├── engine/     # Core/Index, Delivery/Change, module system, storage, and project registry
│   ├── cli/        # umbraloom command-line entry point and composition root
│   └── test-kit/   # Test doubles and temporary directory helpers
├── docs/           # Documentation and architecture decision records
├── examples/       # Examples (added in later phases)
└── .github/        # CI, release, and community templates
```

## Architecture

- **Engine**: Core/Index, folder storage backend, file locks, project pointers, deliveries, versioned specs, change state machine, event/trace logs, local selection, local module store, capability inventory, and version pinning;
- **CLI**: command registration, context resolution, argument parsing, and dependency composition;
- **Test kit**: `FakeClock`, `SequentialIdGenerator`, and `createTempDirectory`;
- **Later phases**: host adapters, stage workflow, semantic skills, listening connectors, and a module catalog.

See [docs/](docs/README.md) for the data formats and boundaries.

## Implemented

### P1: Cores, Index, and projects

- A local index at `$UMBRALOOM_HOME/index.yaml`, defaulting to `~/.umbraloom/index.yaml`;
- Personal and team Cores backed by the folder provider, without requiring Git;
- Creating, joining, switching, and listing Cores;
- Project attachment through `.umbraloom/project.yaml`, Core-side project records, and parent-directory lookup;
- Shared-directory locking and timeout errors.

### P2: Deliveries, specs, and changes

- Deliveries bind one or more projects and have `active` / `archived` status;
- Specs support delivery and project scopes and keep complete version snapshots; `kind: requirement` marks requirement items;
- The change state machine is `proposed → approved → applied → verified → archived`;
- Approval binds a content hash, and archive checks `baseVersion` before merging multiple specs;
- A change can cover shared delivery specs and specs of multiple projects;
- Tasks and evidence references can be stored in a change and viewed with `change show`;
- Append-only event and trace logs; archived spec versions point back to their source change;
- Local delivery selection is keyed by **Core + Project**, auto-selects new deliveries, and clears stale selections;
- CLI: `delivery create/list/use/archive`, `change create/list/show/approve/apply/verify/archive`, `spec list/show`, and `status`.

See [docs/delivery-and-change.md](docs/delivery-and-change.md) for change files, approval hashes, events/traces, and the selection format.

### P3: Module system, capability inventory, and version pinning

- A local module store at `$UMBRALOOM_HOME/modules/`; modules declare semantic versions, types, and capabilities in `module.yaml`;
- Install, enable, disable, remove, and active-version switching; the capability inventory includes only the active versions of enabled modules;
- Delivery `moduleVersions` pin exact module versions, with `pin` / `unpin` commands and audit events;
- A resolver checks pinned versions against the local store as the entry point for host adapters in later phases;
- CLI: `module install/list/show/enable/disable/remove/capabilities/pin/unpin` and `delivery show`.

See [docs/modules.md](docs/modules.md) for the module contract, store layout, and pinning semantics.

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

P2 delivery example (assuming projects `backend` and `frontend` are attached):

```bash
node packages/cli/dist/index.js delivery create "Order refunds" --projects backend,frontend
node packages/cli/dist/index.js change create --file change.yaml
node packages/cli/dist/index.js change approve <change-id>
node packages/cli/dist/index.js change apply <change-id>
node packages/cli/dist/index.js change verify <change-id>
node packages/cli/dist/index.js change archive <change-id>
node packages/cli/dist/index.js spec show <spec-id>
node packages/cli/dist/index.js status
```

See [docs/delivery-and-change.md](docs/delivery-and-change.md) for the `change.yaml` format.

P3 module and version-pinning example:

```bash
node packages/cli/dist/index.js module install ./modules/order-skill
node packages/cli/dist/index.js module list
node packages/cli/dist/index.js module capabilities
node packages/cli/dist/index.js module pin order-skill 0.1.0
node packages/cli/dist/index.js delivery show order-refunds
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

- Claude Code and Codex host adapters and semantic skills (P4);
- Stage specifications, gates, and re-entry from any stage (P5);
- Local directory and inbox listening (P6);
- Yuque, Feishu, DingTalk, and Tencent Meeting connectors (P7);
- Module catalog and optional remote backends (P8).

## Extension development

The P3 module contract and local module store are now available. Host adapters, semantic skills, and connectors will arrive in later phases; their public contracts and developer guides will be added under `docs/` as they land.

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
