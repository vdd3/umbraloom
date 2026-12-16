# Host Adapters and Semantic Skills

P4 adds project-local integrations for Claude Code, Codex, Qoder, and DeepSeek Harness, plus the semantic skill foundation that lets installable P3 modules reach those hosts. Host adapters generate native commands and copy enabled semantic skills into host skill directories. The engine and CLI remain deterministic and model-free; the host agent performs the semantic work.

Install the CLI with `npm install -g @umbraloom/cli`, or use `node packages/cli/dist/index.js` from a built checkout in place of `umbraloom` in the examples below. The generated host commands invoke an `umbraloom` executable, so install the CLI on `PATH` before using them.

## Host integration model

Host adapters ship in the `@umbraloom/hosts` package. The engine does not depend on Claude Code, Codex, Qoder, or DeepSeek Harness; the CLI composes the host service with the local module store and delivery selection.

The integrations are project-local:

- Generated command files and semantic skill directories live under the project's host directories.
- `.umbraloom/hosts/<host-id>.yaml` records the directories managed by that host integration and the semantic skill versions installed.
- Installing, refreshing, and removing an integration only manages paths recorded in that state file. It refuses to overwrite an existing directory that it does not own.

The built-in host adapters are:

| Host ID            | Host             | Command surface                               | Semantic skill directory |
| ------------------ | ---------------- | --------------------------------------------- | ------------------------ |
| `claude-code`      | Claude Code      | `.claude/commands/umbraloom/<command>.md`     | `.claude/skills/<name>/` |
| `codex`            | Codex            | `.agents/skills/umbraloom-<command>/SKILL.md` | `.agents/skills/<name>/` |
| `qoder`            | Qoder            | `.qoder/commands/umbraloom/<command>.md`      | `.qoder/skills/<name>/`  |
| `deepseek-harness` | DeepSeek Harness | `.dsh/skills/umbraloom-<command>/SKILL.md`    | `.dsh/skills/<name>/`    |

Claude Code uses native project slash commands. Codex and DeepSeek Harness use project skill directories and expose their commands as skills. Qoder uses native project commands plus project skills. Claude Code and Qoder command files use their own frontmatter formats; Codex and DeepSeek Harness command files are Agent Skills `SKILL.md` files. DeepSeek Harness command skills set `disable-model-invocation: true` and `user-invocable: true`, so users invoke them explicitly with `/umbraloom-*`.

DeepSeek Harness discovers project skills at the nearest Git ancestor's `.dsh/skills` (or the current working directory when there is no Git root). Run `host install deepseek-harness` from the same project root used by DeepSeek Harness. Umbraloom uses `.dsh/skills` rather than DeepSeek Harness's shared `.agents/skills` root so each host integration owns a distinct directory.

Host file layouts come from the [Claude Code skills documentation](https://code.claude.com/docs/en/skills), [Codex skills documentation](https://developers.openai.com/codex/skills), [Qoder commands](https://www.alibabacloud.com/help/en/lingma/command) and [Qoder skills](https://www.alibabacloud.com/help/en/lingma/qoder-skills) documentation, and the DeepSeek Harness skill filesystem documentation in the installed `@deepseek-ai/dsh-skill-filesystem` package. Verify the current host documentation when upgrading an adapter.

## Commands

The built-in hosts install the lifecycle and stage command surfaces:

| Command   | Purpose                                                            | Maps to                      |
| --------- | ------------------------------------------------------------------ | ---------------------------- |
| `status`  | Inspect the Core, delivery, stage, specs, sources, and tasks       | `umbraloom status`           |
| `recall`  | Search archived requirement memory, specs, sources, and knowledge  | `umbraloom recall`           |
| `stage`   | Inspect the current stage and its gate                             | `umbraloom stage show`       |
| `advance` | Advance the current stage when its gate is ready                   | `umbraloom stage next`       |
| `reopen`  | Re-enter an earlier stage and reset later stages                   | `umbraloom stage reopen`     |
| `propose` | Draft a change proposal and record it as proposed                  | `umbraloom change create`    |
| `apply`   | Accept a proposal, mark it applied, and start implementation       | `umbraloom change apply`     |
| `revise`  | Revise an active change's targets or task plan from user feedback  | `umbraloom change revise`    |
| `verify`  | Verify an applied change and merge its targets into current specs  | `umbraloom change verify`    |
| `archive` | Archive a completed delivery as a finished requirement in the Core | `umbraloom delivery archive` |

Invocation differs by host:

- Claude Code: `/umbraloom:status`, `/umbraloom:recall`, `/umbraloom:stage`, `/umbraloom:advance`, `/umbraloom:reopen`, `/umbraloom:propose`, `/umbraloom:apply`, `/umbraloom:revise`, `/umbraloom:verify`, `/umbraloom:archive`.
- Codex: `$umbraloom-status`, `$umbraloom-recall`, `$umbraloom-stage`, `$umbraloom-advance`, `$umbraloom-reopen`, `$umbraloom-propose`, `$umbraloom-apply`, `$umbraloom-revise`, `$umbraloom-verify`, `$umbraloom-archive`.
- Qoder: `/umbraloom:status`, `/umbraloom:recall`, `/umbraloom:stage`, `/umbraloom:advance`, `/umbraloom:reopen`, `/umbraloom:propose`, `/umbraloom:apply`, `/umbraloom:revise`, `/umbraloom:verify`, `/umbraloom:archive`.
- DeepSeek Harness: `/umbraloom-status`, `/umbraloom-recall`, `/umbraloom-stage`, `/umbraloom-advance`, `/umbraloom-reopen`, `/umbraloom-propose`, `/umbraloom-apply`, `/umbraloom-revise`, `/umbraloom-verify`, `/umbraloom-archive`.

The generated prompts preserve the lifecycle, verification, and stage gates:

- `status` and `propose` read the stage workflow; `propose` uses the current stage's required spec kinds for new stage specs and checks prior memory with `recall`.
- `recall` searches archived deliveries, specs, sources, and confirmed knowledge without changing records.
- `stage` reports the current stage, statuses, and gate blockers without changing state. It can inspect a custom plan with `stage plan show`; custom plans are set only on explicit user request before any stage is done.
- `advance` runs `stage next` only when the gate is ready; it never bypasses a blocker.
- `reopen` requires explicit user confirmation because it resets later stages.
- `propose` writes a draft under `.umbraloom/drafts/<name>.yaml` and creates a proposed change. There is no approval command.
- `apply` accepts a proposed change, records it as applied, then has the host derive or refine spec-referenced tasks and implement the work with its own tools. The host builds the framework first when in the framework stage.
- `revise` handles user feedback while work is in progress: the host updates targets or tasks, confirms the concrete revision with the user, and writes it through `umbraloom change revise`. It does not create an approval gate.
- `verify` checks for test analysis or test cases in the Core before running verification; it can record optional evidence with `change evidence`, then `umbraloom change verify` marks the change verified and merges its specs. Plan coverage, task completion, and evidence are non-blocking.
- `archive` only archives a completed delivery and requires every stage to be done, every change merged, and no open tasks. An optional completion note is passed with `--note`.

Stage progression remains explicit. The host prompts do not advance or reopen a stage without a user request, and they do not edit Core files. The host uses its own tools, MCP servers, CLI commands, and skills to read remote sources, inspect files, edit code, and run tests. See [Stage Workflow](stage-workflow.md) for the default plan, gates, and re-entry semantics, and [Sources](sources.md) for the source interface.

## Built-in capability skills

`host install` also installs four built-in capability skills. They are command-independent instructions that host agents can load when relevant; the workflow commands remain the explicit user-invoked actions.

| Skill                   | Use for                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| `umbraloom-core-access` | Locating the local Core with `umbraloom core path`, reading its layout, and read-only rules |
| `umbraloom-memory`      | Recall, knowledge curation, source/snapshot access, and verification evidence               |
| `umbraloom-delivery`    | Stage/spec semantics, live Change plans, revisions, verification, and delivery archive      |
| `umbraloom-sync`        | Refreshing or pushing a local Core replica and resolving sync conflict workspaces           |

The capability skills are generated as ordinary host skill directories:

- Claude Code: `.claude/skills/<skill-name>/SKILL.md`
- Codex: `.agents/skills/<skill-name>/SKILL.md`
- Qoder: `.qoder/skills/<skill-name>/SKILL.md`
- DeepSeek Harness: `.dsh/skills/<skill-name>/SKILL.md`

`host status` lists both capability skills and user semantic skills. They can be accessed directly, and compatible hosts may select them automatically from their descriptions. The built-in Core access skill tells the host to read local Core files read-only and to use the CLI for derived state and all writes. The sync skill points the host at the conflict workspace and keeps conflict merging out of the Core directory; see [Core Synchronization](core-sync.md).

## Semantic skills

A semantic skill is a P3 module with `type: semantic-skill` and a valid `SKILL.md`. P4 installs enabled semantic skills into each host at the versions selected for the current delivery:

- If the selected delivery pins a semantic skill module, that exact version is used.
- If the module is not pinned, the enabled active version is used.
- Disabled modules are not exported.
- A pin that names an uninstalled version fails the host install.
- If no delivery is selected, active versions of enabled semantic skills are used.

Re-run `umbraloom host install <host-id>` after changing the selected delivery, its module pins, or the module's enabled state. The generated semantic skill directories follow the module ID, and their `SKILL.md` frontmatter name must match that ID. The module package is copied into the host skill directory, so accompanying scripts or references remain available.

Semantic skills are invoked by their module ID. Hosts may also select them automatically from their descriptions; direct invocation uses `/skill-name` in Claude Code, Qoder, and DeepSeek Harness, and `$skill-name` in Codex.

The module contract and validation rules are documented in [Modules, Capabilities, and Version Pinning](modules.md).

## Usage

```bash
umbraloom module install ./path/to/order-skill
umbraloom module pin order-skill 0.1.0
umbraloom host install claude-code
umbraloom host install codex
umbraloom host install qoder
umbraloom host install deepseek-harness
umbraloom host status
umbraloom host list
```

Run host commands inside an attached project. `host install` uses the selected delivery's pins if one is selected; `host status` and `host remove` only need the project pointer.

```bash
umbraloom host status claude-code
umbraloom host status codex
umbraloom host remove claude-code
```

`host list` marks hosts installed in the current project with `*`. `host status` prints the managed command surfaces and semantic skill versions:

```yaml
schemaVersion: 1
host: claude-code
directories:
  - kind: commands
    path: .claude/commands/umbraloom
  - kind: semantic-skill
    path: .claude/skills/order-skill
    moduleId: order-skill
    moduleVersion: 0.1.0
```

The actual state file is `.umbraloom/hosts/claude-code.yaml`.

## Boundaries

P4–P8 do not include:

- the execution, sandboxing, or dynamic loading of module code;
- loading installable host-adapter modules from the P3 module store;
- remote module catalogs or host-specific prompts in user-level home directories;
- built-in provider authentication, permissions, or platform-specific connectors;
- automatic knowledge extraction or vector-based recall.

Generated host files are ordinary project files. Commit them when the team should share the same command surfaces; each developer still needs the pinned semantic skill modules installed locally. Re-run `host install` after changing local selections or module pins.
