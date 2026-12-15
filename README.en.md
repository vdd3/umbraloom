# Umbraloom

Umbraloom is a delivery workflow and long-lived memory tool for coding agents. It starts with product prototypes and early requirement discussions, keeps a record of meetings and documents, produces a specification for each delivery stage, and then delivers code through a framework-first workflow.

> Status: **P5 — stage workflow, gates, framework-first delivery, and re-entry from any stage are implemented**. Local listening and external connectors remain planned.

## Documentation

- [Documentation index](docs/README.md)
- [Cores, Index, and Projects](docs/core-and-index.md)
- [Deliveries, Specs, and Changes](docs/delivery-and-change.md)
- [Stage Workflow](docs/stage-workflow.md)
- [Modules, Capabilities, and Version Pinning](docs/modules.md)
- [Host Adapters and Semantic Skills](docs/hosts-and-skills.md)
- [Architecture decision records](docs/adr/)
- [Roadmap](ROADMAP.md)
- [中文 README](README.md)

## Examples

- [Examples](examples/README.md) (will grow with feature phases)

## Repository layout

```text
.
├── packages/
│   ├── engine/     # Core/Index, Delivery/Change, stage workflow, module system, storage, and project registry
│   ├── hosts/      # Claude Code, Codex, Qoder, and DeepSeek Harness adapters
│   ├── cli/        # umbraloom command-line entry point and composition root
│   └── test-kit/   # Test doubles and temporary directory helpers
├── docs/           # Documentation and architecture decision records
├── examples/       # Examples (added in later phases)
└── .github/        # CI, release, and community templates
```

## Architecture

- **Engine**: Core/Index, folder storage backend, file locks, project pointers, deliveries, versioned specs, change state machine, stage workflow and gates, event/trace logs, local selection, local module store, capability inventory, and version pinning;
- **Hosts**: project-level Claude Code, Codex, Qoder, and DeepSeek Harness commands, semantic skill export, and integration state;
- **CLI**: command registration, context resolution, argument parsing, and dependency composition;
- **Test kit**: `FakeClock`, `SequentialIdGenerator`, and `createTempDirectory`;
- **Later phases**: listening connectors and a module catalog.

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
- A resolver checks pinned versions against the local store for host integration;
- CLI: `module install/list/show/enable/disable/remove/capabilities/pin/unpin` and `delivery show`.

See [docs/modules.md](docs/modules.md) for the module contract, store layout, and pinning semantics.

### P4: Host adapters and semantic skills

- A new `@umbraloom/hosts` package with project-level Claude Code, Codex, Qoder, and DeepSeek Harness adapters;
- Native command surfaces: `/umbraloom:*` commands in Claude Code and Qoder, `$umbraloom-*` skills in Codex, and `/umbraloom-*` skills in DeepSeek Harness;
- Semantic skill modules must provide a valid `SKILL.md`; host installation exports only enabled modules and prefers the current delivery's version pins;
- Host integration state lives in `.umbraloom/hosts/<host>.yaml`; install, refresh, and remove operate only on managed paths;
- CLI: `host list/install/status/remove`.

See [docs/hosts-and-skills.md](docs/hosts-and-skills.md) for file layouts, semantic skill installation rules, and current boundaries.

### P5: Stage workflow, gates, and re-entry

- Deliveries default to `requirements → design → framework → fill → verify`; each stage binds specs through a `specKind` (`requirement`, `design`, `framework`, `implementation`, and `verification`);
- `framework` always precedes `fill`, enforcing framework-first delivery; stage statuses are `pending`, `active`, and `done`, with at most one active stage;
- Stage gates require earlier stages to be done, the stage specification to exist, and related changes to be archived; blockers name missing specs or open changes;
- `stage next` advances manually; `stage reopen <stage-id>` re-enters any completed stage and resets that stage and every later stage;
- Stage state lives in the delivery's `workflow.yaml`, with `stage.completed` and `stage.reopened` events;
- CLI: `stage list/show/next/reopen`; `status` also shows the current stage; host commands add `stage`, `advance`, and `reopen`.

See [docs/stage-workflow.md](docs/stage-workflow.md) for stage specifications, gates, and re-entry semantics.

## Install and run

Install from npm:

```bash
npm install -g @umbraloom/cli
umbraloom init --mode personal --name Personal
umbraloom project add
umbraloom core list
umbraloom doctor
```

Or build from source:

```bash
pnpm install
pnpm build
```

When running from source, use `node packages/cli/dist/index.js` in place of `umbraloom` in the examples.

P2 delivery example (assuming projects `backend` and `frontend` are attached):

```bash
umbraloom delivery create "Order refunds" --projects backend,frontend
umbraloom change create --file change.yaml
umbraloom change approve <change-id>
umbraloom change apply <change-id>
umbraloom change verify <change-id>
umbraloom change archive <change-id>
umbraloom spec show <spec-id>
umbraloom status
```

See [docs/delivery-and-change.md](docs/delivery-and-change.md) for the `change.yaml` format.

P3 module and version-pinning example:

```bash
umbraloom module install ./modules/order-skill
umbraloom module list
umbraloom module capabilities
umbraloom module pin order-skill 0.1.0
umbraloom delivery show order-refunds
```

P4 host integration example:

```bash
umbraloom host list
umbraloom module install ./modules/order-skill
umbraloom module pin order-skill 0.1.0
umbraloom host install claude-code
umbraloom host install codex
umbraloom host install qoder
umbraloom host install deepseek-harness
umbraloom host status
```

P5 stage workflow example:

```bash
umbraloom stage list
umbraloom stage show
umbraloom stage next
umbraloom stage reopen <stage-id>
```

See [docs/stage-workflow.md](docs/stage-workflow.md) for stage specification creation, gates, and re-entry examples.

When running from a source build, generated host commands invoke the `umbraloom` executable; put the built CLI on `PATH`, or use the globally installed npm command.

Team Core example:

```bash
umbraloom init --mode team --name Acme --location /path/to/shared-core
umbraloom core join /path/to/shared-core
umbraloom project add --core acme
```

Routine checks:

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
```

## Planned

- Local directory and inbox listening (P6);
- Yuque, Feishu, DingTalk, and Tencent Meeting connectors (P7);
- Module catalog and optional remote backends (P8).

## Extension development

The P3 module contract and local module store, P4 built-in host adapters, and P5 stage workflow are now available. Listening connectors and the module catalog will arrive in later phases; their public contracts and developer guides will be added under `docs/` as they land.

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
