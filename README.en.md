# Umbraloom

**A delivery workflow and long-lived memory for coding agents.**

[![CI](https://img.shields.io/github/actions/workflow/status/vdd3/umbraloom/ci.yml?branch=main&style=flat-square)](https://github.com/vdd3/umbraloom/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@umbraloom/cli?style=flat-square)](https://www.npmjs.com/package/@umbraloom/cli)
[![Node](https://img.shields.io/node/v/@umbraloom/cli?style=flat-square)](https://nodejs.org/)
[![License](https://img.shields.io/github/license/vdd3/umbraloom?style=flat-square)](LICENSE)

English | [简体中文](README.md)

Umbraloom is a local-first open-source tool that gives coding agents a continuous delivery workflow and long-lived memory. It records sources such as prototypes, meetings, and documents as links, metadata, and snapshots, turns them into a specification for each delivery stage, manages every change through the Change lifecycle, delivers code framework-first, and keeps spec versions, events, trace links, and knowledge candidates in a Core.

Coding agents do the understanding, generation, and implementation. Umbraloom provides the structure, gates, and memory.

## What it solves

- Context disappears when a session ends, so important decisions do not survive across sessions.
- Requirements, system analysis, implementation, and verification live in different documents or conversations without clear state or traceability.
- Teams need a repeatable delivery baseline across projects and agents, not a set of one-off prompts.
- Framework-first delivery is difficult to sustain without explicit stages and gates.

## How it works

A delivery moves through stage specifications. Inputs become the specification for the current stage, every modification is proposed as a Change, the user starts implementation, and verification merges the result; frameworks and interfaces come before content and verification, and the whole delivery is archived once the requirement ends, leaving spec versions, events, and trace links in the Core as the baseline for the next round.

![The Umbraloom delivery loop](docs/assets/readme/delivery-loop.png)

_From prototypes, meetings, and documents through stage specs, changes, framework, fill, and verification; the whole delivery is archived into persistent Core memory when the requirement ends._

## Core capabilities

| Capability                  | Description                                                                                                                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stage workflow              | Default `requirements → system-analysis → framework → fill → verify`; `framework` always precedes `fill`; verify needs test analysis or cases; deterministic gates, custom plans before work starts, and re-entry from any completed stage. |
| Change control              | `proposed → applied → verified → merged`, with spec-derived live task plans that can be revised, optional verification evidence, automatic spec merge at verification, retryable `baseVersion` conflicts, and delivery-level archive.       |
| Sources                     | Links, metadata, access hints, and text snapshots for Yuque, Git, local files, and other sources; local import and directory watching.                                                                                                      |
| Long-lived memory           | Spec versions, event logs, trace links, and knowledge entries persist in the Core; `knowledge` supports candidate, confirmed, and superseded states, and `recall` searches archived deliveries for reuse.                                   |
| Modules and semantic skills | Local module store, capability inventory, delivery-level version pins, and enabled modules exported to host projects.                                                                                                                       |
| Host integration            | Project-local native commands plus local Core access, memory, delivery, and sync capability skills for Claude Code, Codex, Qoder, and DeepSeek Harness.                                                                                     |
| Core sync                   | Local replicas with the same logical Core ID; whole-Core three-way sync over a shared folder or Git, directional refresh/push, and host-agent conflict merging in a local workspace.                                                        |
| Local-first                 | Personal and team Cores use a folder backend without requiring Git; team Cores can be shared or replicated for explicit sync.                                                                                                               |

## Quick start

Install only the CLI; npm installs `@umbraloom/engine` and `@umbraloom/hosts` for you:

```bash
npm install -g @umbraloom/cli
```

Initialize a personal Core and create a delivery:

```bash
umbraloom init -p
umbraloom project add
umbraloom delivery create "Order refunds"
umbraloom stage list
umbraloom host install claude-code
```

Then use `/umbraloom:stage` or `/umbraloom:status` from Claude Code. Common arguments have short forms, such as `init -p/-t`, `change create -f <path>`, and `spec list -d <delivery-id>`; run `umbraloom <command> --help` for the full list. See [Deliveries, Specs, and Changes](docs/delivery-and-change.md) and [Stage Workflow](docs/stage-workflow.md) for stage specification creation, Change files, and the complete workflow; see [Sources](docs/sources.md) for sources and snapshots, and [Core Synchronization](docs/core-sync.md) for local replicas and team sync.

## Supported hosts

| Host             | Command form           | Example            |
| ---------------- | ---------------------- | ------------------ |
| Claude Code      | `/umbraloom:<command>` | `/umbraloom:stage` |
| Codex            | `$umbraloom-<command>` | `$umbraloom-stage` |
| Qoder            | `/umbraloom:<command>` | `/umbraloom:stage` |
| DeepSeek Harness | `/umbraloom-<command>` | `/umbraloom-stage` |

Available commands include `status`, `recall`, `stage`, `advance`, `reopen`, `propose`, `apply`, `revise`, `verify`, and `archive`. Hosts read Core context, plans, specs, sources, snapshots, knowledge, and evidence through the CLI, semantic skills, and local Core files. See [Host Adapters and Semantic Skills](docs/hosts-and-skills.md) for file layouts and installation rules.

## Architecture

![Umbraloom system architecture](docs/assets/readme/system-architecture.png)

_CLI and host commands call the deterministic engine through structured results; the ports layer isolates storage, locks, hosts, and sources; the Core persists delivery state and long-lived memory._

- **Interaction**: CLI, host commands, and semantic skills connect agents to Umbraloom.
- **Engine**: deterministic and model-free; it owns Core/Index, Delivery/Stage, Change, sources and snapshots, tasks, Memory/Trace, modules, and local selection.
- **Ports & adapters**: `StorageProvider`, `LockManager`, host adapters, and source adapters provide stable extension boundaries; remote sources are accessed through the host's existing tools.
- **Runtime & storage**: the local Home stores the Index, context, and locks; the Folder Core stores deliveries, specs, changes, and logs and can be shared by a team.

## Documentation

- [Documentation index](docs/README.md)
- [Cores, Index, and Projects](docs/core-and-index.md)
- [Deliveries, Specs, and Changes](docs/delivery-and-change.md)
- [Stage Workflow](docs/stage-workflow.md)
- [Sources](docs/sources.md)
- [Knowledge, Recall, and Evidence](docs/memory-and-recall.md)
- [Project Onboarding and Delivery Archive](docs/project-onboarding.md)
- [Modules, Capabilities, and Version Pinning](docs/modules.md)
- [Host Adapters and Semantic Skills](docs/hosts-and-skills.md)
- [Architecture decision records](docs/adr/)
- [简体中文 README](README.md)

## Development and contributing

Build and test from source:

```bash
pnpm install
pnpm build
pnpm test
```

When running from a source build, use `node packages/cli/dist/index.js` in place of `umbraloom`. Before contributing, read [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [SECURITY.md](SECURITY.md), and [SUPPORT.md](SUPPORT.md). Use [GitHub Issues](https://github.com/vdd3/umbraloom/issues) for bugs and feature requests.

## License

[Apache License 2.0](LICENSE)

## Acknowledgements

- [OpenSpec](https://github.com/Fission-AI/OpenSpec) for inspiration on the spec-driven change workflow.
