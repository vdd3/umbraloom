# Host Adapters and Semantic Skills

P4 adds project-local integrations for Claude Code, Codex, Qoder, and DeepSeek Harness, plus the semantic skill foundation that lets installable P3 modules reach those hosts. Host adapters generate native commands and copy enabled semantic skills into host skill directories. The engine and CLI remain deterministic and model-free; the host agent performs the semantic work.

From a built checkout, use `node packages/cli/dist/index.js` in place of `umbraloom` in the examples below. The generated host commands invoke an `umbraloom` executable, so make the built CLI available on `PATH` while testing from source.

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

P4 installs these command surfaces over the current P2 lifecycle:

| Command   | Purpose                                                              | Maps to                    |
| --------- | -------------------------------------------------------------------- | -------------------------- |
| `status`  | Inspect the current Core, delivery, specs, and changes               | `umbraloom status`         |
| `propose` | Draft a change proposal and record it as proposed                    | `umbraloom change create`  |
| `approve` | Review a proposed change and record the user's approval              | `umbraloom change approve` |
| `apply`   | Apply an approved change and record it as applied                    | `umbraloom change apply`   |
| `verify`  | Verify an applied change and record the result                       | `umbraloom change verify`  |
| `archive` | Archive a verified change and merge its targets into versioned specs | `umbraloom change archive` |

Invocation differs by host:

- Claude Code: `/umbraloom:status`, `/umbraloom:propose`, `/umbraloom:approve`, `/umbraloom:apply`, `/umbraloom:verify`, `/umbraloom:archive`.
- Codex: `$umbraloom-status`, `$umbraloom-propose`, `$umbraloom-approve`, `$umbraloom-apply`, `$umbraloom-verify`, `$umbraloom-archive`.
- Qoder: `/umbraloom:status`, `/umbraloom:propose`, `/umbraloom:approve`, `/umbraloom:apply`, `/umbraloom:verify`, `/umbraloom:archive`.
- DeepSeek Harness: `/umbraloom-status`, `/umbraloom-propose`, `/umbraloom-approve`, `/umbraloom-apply`, `/umbraloom-verify`, `/umbraloom-archive`.

The generated prompts preserve the lifecycle and approval gates:

- `propose` writes a draft under `.umbraloom/drafts/<name>.yaml` and creates a proposed change without approving it.
- `approve` requires explicit user confirmation and records the approver label when supplied.
- `apply`, `verify`, and `archive` stop when the change is not in the required state.

P5 will add stage specifications, framework-first delivery rules, and re-entry from any stage. The P4 commands are the host-facing entry points that P5 can build on.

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

P4 does not include:

- stage specifications or framework-first delivery (P5);
- the execution, sandboxing, or dynamic loading of module code;
- loading installable host-adapter modules from the P3 module store;
- remote module catalogs or host-specific prompts in user-level home directories;
- listening, source connectors, or MCP.

Generated host files are ordinary project files. Commit them when the team should share the same command surfaces; each developer still needs the pinned semantic skill modules installed locally. Re-run `host install` after changing local selections or module pins.
