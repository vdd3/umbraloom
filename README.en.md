# Umbraloom

**A requirement delivery tool for AI agents: Core as the basis, Spec as the axis.**

[![CI](https://img.shields.io/github/actions/workflow/status/vdd3/umbraloom/ci.yml?branch=main&style=flat-square)](https://github.com/vdd3/umbraloom/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@umbraloom/cli?style=flat-square)](https://www.npmjs.com/package/@umbraloom/cli)
[![Node](https://img.shields.io/node/v/@umbraloom/cli?style=flat-square)](https://nodejs.org/)
[![License](https://img.shields.io/github/license/vdd3/umbraloom?style=flat-square)](LICENSE)

English | [简体中文](README.md)

Umbraloom is a requirement delivery tool built on local storage and explicit sync for AI agents that can use files, CLI commands, and tools. It records sources such as prototypes, meetings, and documents as links, metadata, and snapshots, keeps requirement basis in a Core, uses versioned specifications (Spec) as the delivery structure, drives iteration through Changes, and tracks how requirement changes propagate through impact analysis. At archive time, the Agent extracts the delivery's business-logic increment from code, specifications, and verification records and merges it into the Core's overall business logic. We call this Core + Spec delivery model Structured Delivery Management (SDM).

AI agents do the understanding, generation, and implementation. Umbraloom provides the structure, change propagation, and memory.

## What it solves

- Context disappears when a session ends, so important decisions do not survive across sessions.
- Requirements, system analysis, implementation, and verification live in different documents or conversations without clear state or traceability.
- Requirements change over time, but requirement, design, and test documents lack dependency links, so it is hard to know which downstream documents must change.
- Teams need a repeatable delivery baseline across projects and agents, not a set of one-off prompts.

## How it works

A delivery is driven by Core basis: inputs become sources, knowledge, and evidence in the Core, then requirement, system analysis, implementation, and verification specifications. Every modification is proposed as a Change, started by the user, implemented by the host, and merged at verification. Requirements can change at any time, and basis relationships identify affected downstream documents; framework-first remains useful guidance rather than a gate. The whole delivery is archived once the requirement ends, leaving spec versions, events, and trace links in the Core as the baseline for the next round. On first use of a project, the Agent analyzes the complete project and creates the business-logic baseline; at archive time it applies the delivery's business-logic increment, so the next delivery starts from the latest business logic.

![The Umbraloom delivery loop](docs/assets/readme/delivery-loop.png)

_Agents turn inputs such as prototypes, meetings, and documents into Core basis; that basis drives versioned specifications, Changes, and impact analysis; at archive time the delivery updates business logic, and business logic, specs, and knowledge remain in persistent Core memory._

## Core capabilities

| Capability                   | Description                                                                                                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core basis                   | Sources, snapshots, knowledge, and evidence live in the Core as the requirement basis and long-lived delivery memory.                                                                                                                 |
| Specifications               | Versioned specifications record `basis`; `spec stale` and `spec impact` track how requirement changes affect downstream documents.                                                                                                    |
| Business logic               | A versioned, Core-level overall business-logic model; a full project baseline on first use, delivery increments merged at archive, and Knowledge as its concise index.                                                                |
| Branch binding               | A branch binds at most one Delivery, and one Delivery can bind multiple branches; `delivery use` binds explicitly instead of guessing.                                                                                                |
| Change iteration             | `proposed → applied → verified → merged`, with spec-derived live task plans that can be revised, optional verification evidence, automatic spec merge at verification, retryable `baseVersion` conflicts, and delivery-level archive. |
| Long-lived memory            | Spec versions, event logs, trace links, and knowledge entries persist in the Core; `knowledge` supports candidate, confirmed, and superseded states, and `recall` searches archived deliveries for reuse.                             |
| Agent integration            | User-level commands or skills for 12 Agents; `host init` copies full project-level content for project-scoped Agents, and `umbraloom-guide` explains the workflow.                                                                    |
| Core sync                    | Local replicas with the same logical Core ID; whole-Core three-way sync over a shared folder or Git, directional refresh/push, and Agent conflict merging in a local workspace.                                                       |
| Stage templates              | Default `requirements → system-analysis → framework → fill → verify` document-kind guidance; templates can change at any time and framework-first is advice, not a gate.                                                              |
| Sources                      | Links, metadata, access hints, and text snapshots for Yuque, Git, local files, and other sources; local import and directory watching.                                                                                                |
| Modules                      | Local module store, capability inventory, and delivery-level version pins; semantic-skill export is no longer provided.                                                                                                               |
| Local storage, explicit sync | Personal and team Cores use a folder backend without requiring Git; team Cores can be shared or replicated for explicit sync.                                                                                                         |

## Quick start

Requires Node.js 22.12 or newer. Install only the CLI; npm installs `@umbraloom/engine` and `@umbraloom/hosts` for you.

### Core commands

| Command                                | Purpose                                                |
| -------------------------------------- | ------------------------------------------------------ |
| `umbraloom host install <agent>`       | Register Agent commands and capability skills globally |
| `umbraloom init -p`                    | Initialize a personal Core                             |
| `umbraloom project add`                | Attach the current project to a Core                   |
| `umbraloom business show`              | Show the latest overall business logic                 |
| `umbraloom delivery create "<name>"`   | Create a delivery                                      |
| `umbraloom delivery use <delivery-id>` | Bind a Delivery to the current branch                  |
| `umbraloom spec list -d <delivery-id>` | List current specs                                     |
| `umbraloom change create -f <file>`    | Create a Change from a YAML file                       |
| `umbraloom stage list`                 | Inspect the current delivery's stage template          |
| `umbraloom status`                     | Show the current Core, project, branch, and binding    |
| `umbraloom core path`                  | Print the local path of the current Core               |

### macOS / Linux

```bash
npm install -g @umbraloom/cli
umbraloom host install claude-code
cd /path/to/your-project
umbraloom init -p
umbraloom project add
umbraloom delivery create "Order refunds"
umbraloom delivery use order-refunds
umbraloom status
```

### Windows

PowerShell is recommended on Windows.

```powershell
npm install -g @umbraloom/cli
umbraloom host install claude-code
Set-Location 'C:\path\to\your-project'
umbraloom init -p
umbraloom project add
umbraloom delivery create "Order refunds"
umbraloom delivery use order-refunds
umbraloom status
```

- Quote paths that contain spaces with single quotes, for example `umbraloom core join 'D:\Team\Umbraloom Core'`.
- If `umbraloom` is not recognized, reopen the terminal. If it is still missing, check that npm's global bin directory, normally `%APPDATA%\npm`, is on `PATH`; `Get-Command umbraloom` shows the command PowerShell resolves.
- The default local home is `C:\Users\<name>\.umbraloom`. Set `UMBRALOOM_HOME` to use another location:
  ```powershell
  $env:UMBRALOOM_HOME = 'D:\umbraloom-home'
  umbraloom init -p
  ```
  In Command Prompt, use `set UMBRALOOM_HOME=D:\umbraloom-home`.
- Run the CLI and your Agent in the same environment: use a Windows-native terminal for an Agent running natively on Windows, or install and run Umbraloom inside WSL with Linux paths for an Agent running in WSL. Git Bash uses POSIX paths such as `/c/...`.
- If PowerShell blocks `npm` with an execution-policy error, use `npm.cmd install -g @umbraloom/cli`.

See the [full command reference](docs/commands.md) for all commands, arguments, and options.

In your Agent, run `/umbraloom:setup` to create or join a Core, attach the current project, initialize business logic, and select a Delivery; before delivery commands, follow the `umbraloom-preflight` skill to check context. Common arguments have short forms, such as `init -p/-t`, `change create -f <path>`, and `spec list -d <delivery-id>`; run `umbraloom <command> --help` for the full list. See [Core-Led Iteration and Stage Templates](docs/core-led-iteration.md) for specification basis, iteration, and templates; see [Business Logic](docs/business-logic.md) for the model and increment workflow; see [Deliveries, Specs, and Changes](docs/delivery-and-change.md) for Change files; see [Sources](docs/sources.md) for sources and snapshots, and [Core Synchronization](docs/core-sync.md) for local replicas and team sync.

## Supported agents

Twelve Agents are supported: Claude Code, Codex, Qoder, DeepSeek Harness, Cursor, GitHub Copilot CLI, Gemini CLI, Windsurf, OpenCode, Kiro, JetBrains Junie, and Factory Droid. See [Supported Agents](docs/supported-agents.md) for each host's installation directories, invocation style, and command/skill differences.

If a project-scoped Agent cannot see user-level commands or skills, run `umbraloom host init --all` or `umbraloom host init <host-id>` inside the project to copy the full command/skill set to project level. If the host is not installed globally, the CLI explains how to run `umbraloom host install <host-id>` first.

The installed `umbraloom-guide` skill tells the Agent how to check context, initialize business logic, bind a Delivery, follow the Change workflow, and archive. Available workflow commands include `setup`, `status`, `recall`, `stage`, `propose`, `apply`, `revise`, `verify`, and `archive`. Agents read Core context, plans, specs, basis relationships, sources, snapshots, knowledge, and evidence through the CLI, capability skills, and local Core files. See [Host Adapters and Global Capability Skills](docs/hosts-and-skills.md) for the host model and installation rules.

## Architecture

![Umbraloom architecture](docs/assets/readme/architecture.png)

_CLI, global Agent commands, and capability skills call the deterministic engine through structured results; the ports layer isolates storage, locks, agent adapters, and sources; the Core persists delivery state, business logic, and long-lived memory._

- **Interaction**: CLI, global Agent commands, and capability skills connect agents to Umbraloom.
- **Engine**: deterministic and model-free; it owns Core/Index, Business Logic, Delivery, stage templates, spec basis and impact, Change, sources and snapshots, tasks, Memory/Trace, modules, and branch binding.
- **Ports & adapters**: `StorageProvider`, `LockManager`, host adapters, and source adapters provide stable extension boundaries; remote sources are accessed through the agent's existing tools.
- **Runtime & storage**: the local Home stores the Index, context, and locks; the Folder Core stores deliveries, specs, changes, and logs and can be shared by a team.

## Documentation

- [Documentation index](docs/README.md)
- [Full command reference](docs/commands.md)
- [Cores, Index, and Projects](docs/core-and-index.md)
- [Deliveries, Specs, and Changes](docs/delivery-and-change.md)
- [Core-Led Iteration and Stage Templates](docs/core-led-iteration.md)
- [Business Logic](docs/business-logic.md)
- [Sources](docs/sources.md)
- [Knowledge, Recall, and Evidence](docs/memory-and-recall.md)
- [Project Onboarding and Delivery Archive](docs/project-onboarding.md)
- [Modules, Capabilities, and Version Pinning](docs/modules.md)
- [Host Adapters and Global Capability Skills](docs/hosts-and-skills.md)
- [Supported Agents](docs/supported-agents.md)
- [Built-in Skills](skills/README.md)
- [Core Synchronization](docs/core-sync.md)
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

- [OpenSpec](https://github.com/Fission-AI/OpenSpec) for inspiration on the specification-driven change workflow.
