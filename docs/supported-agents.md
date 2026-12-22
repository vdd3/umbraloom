# Supported Agents

English | [简体中文](supported-agents.zh-CN.md)

Umbraloom installs user-level integrations for the following agents. Run `umbraloom host install <host-id>` once per machine; no Core or project is required. For project-scoped Agents that do not see user-level commands or skills, run `umbraloom host init <host-id>` (or `--all`) from the project after the global install.

The shared `umbraloom-guide` skill is the entry point for direct-use Agents. It tells the Agent when to run `umbraloom status`, initialize a project, bind a Delivery, read Business Logic, follow a Change lifecycle, and update Business Logic before archive. Workflow actions are installed as native host commands where the host has a command surface, otherwise as command-style skills named `umbraloom-<command>`.

## Supported hosts

| Host ID            | Agent              | Integration surface            | User-level directory                               | Project-level directory                        |
| ------------------ | ------------------ | ------------------------------ | -------------------------------------------------- | ---------------------------------------------- |
| `claude-code`      | Claude Code        | Commands and capability skills | `~/.claude/commands/umbraloom`, `~/.claude/skills` | `.claude/commands/umbraloom`, `.claude/skills` |
| `codex`            | Codex              | Workflow and capability skills | `~/.agents/skills`                                 | `.agents/skills`                               |
| `qoder`            | Qoder              | Commands and capability skills | `~/.qoder/commands/umbraloom`, `~/.qoder/skills`   | `.qoder/commands/umbraloom`, `.qoder/skills`   |
| `deepseek-harness` | DeepSeek Harness   | Workflow and capability skills | `~/.dsh/skills`                                    | `.dsh/skills`                                  |
| `cursor`           | Cursor             | Skills                         | `~/.cursor/skills`                                 | `.cursor/skills`                               |
| `copilot-cli`      | GitHub Copilot CLI | Skills                         | `~/.copilot/skills`                                | `.github/skills`                               |
| `gemini-cli`       | Gemini CLI         | Skills                         | `~/.gemini/skills`                                 | `.gemini/skills`                               |
| `windsurf`         | Windsurf           | Skills                         | `~/.codeium/windsurf/skills`                       | `.windsurf/skills`                             |
| `opencode`         | OpenCode           | Skills                         | `~/.config/opencode/skills`                        | `.opencode/skills`                             |
| `kiro`             | Kiro               | Skills                         | `~/.kiro/skills`                                   | `.kiro/skills`                                 |
| `junie`            | JetBrains Junie    | Skills                         | `~/.junie/skills`                                  | `.junie/skills`                                |
| `factory-droid`    | Factory Droid      | Skills                         | `~/.factory/skills`                                | `.factory/skills`                              |

On Windows these paths resolve under `%USERPROFILE%`. For hosts with only a skill surface, the installed skill set includes `umbraloom-guide`, the capability skills, and `umbraloom-<command>` workflow skills.

## How to use a supported Agent

```bash
npm install -g @umbraloom/cli
umbraloom host install cursor
# or another host ID from the table
```

Inside a project, mirror the same host content to the project when the project-scoped Agent cannot see user-level files:

```bash
umbraloom host init cursor
# or every globally installed host
umbraloom host init --all
# convenience during Core initialization
umbraloom init -p --host cursor
```

`host init` copies the full workflow and capability skill set, not only a guide stub. It records project-level state at `.umbraloom/hosts/<host-id>.yaml`. If the host is not installed globally, the command stops and tells the user to run `umbraloom host install <host-id>` first. Project-level content is separate from global state; `host init` can refresh it and will refuse to overwrite unmanaged files.

Open the Agent in the repository and ask it to use Umbraloom, for example:

```text
Use Umbraloom for this project. Run the preflight check and tell me what is missing.
```

The `umbraloom-guide` skill guides the Agent through:

1. `umbraloom status` and `umbraloom-preflight`;
2. Core and project setup when missing;
3. project Business Logic baseline initialization;
4. branch-bound Delivery selection;
5. the `propose → apply → revise → verify → archive` workflow.

`umbraloom-preflight` remains a separate skill for checking the current Core, project, Git branch, bound Delivery, and business logic before every operation.

## Invocation examples

| Host               | Explicit invocation                     |
| ------------------ | --------------------------------------- |
| Claude Code        | `/umbraloom:status`, `/umbraloom:setup` |
| Codex              | `$umbraloom-status`, `$umbraloom-setup` |
| Qoder              | `/umbraloom:status`, `/umbraloom:setup` |
| DeepSeek Harness   | `/umbraloom-status`, `/umbraloom-setup` |
| Kiro               | `/umbraloom-guide`, `/umbraloom-status` |
| GitHub Copilot CLI | `/umbraloom-guide`, `/umbraloom-status` |
| Factory Droid      | `/umbraloom-guide`, `/umbraloom-status` |

Other skill-only hosts discover the skills from their descriptions and expose a skill picker or slash-command list when supported. The `umbraloom-guide` description is written so the Agent can also activate it from a natural-language request.

## Out of scope for this batch

This batch deliberately does not add IDE extension-based hosts (for example Cline, Roo Code, Kilo Code, or Continue), agents covered by another supported host (Qwen Code), or cloud/remote Agents such as Devin, Replit Agent, or OpenHands Cloud. Project-level content is a copy of the same host integration and is managed only through `host init`; other agents remain out of scope.

## Implementation links

- [Host adapters and global capability skills](hosts-and-skills.md)
- [Business Logic](business-logic.md)
- [Built-in skills](../skills/README.md)
- [Architecture decision: global host registration](adr/0017-global-host-branch-binding-and-business-logic.md)

Public host documentation used for the directories and native command surfaces: [Kiro Skills](https://kiro.dev/docs/skills.md), [OpenCode Skills](https://opencode.ai/docs/skills), [Gemini CLI Skills](https://geminicli.com/docs/cli/skills.md), [GitHub Copilot CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference), [Factory Skills](https://docs.factory.com/harness/skills), [Junie Agent Skills](https://junie.jetbrains.com/docs/agent-skills.html), [Cursor Skills](https://cursor.com/docs/skills.md), and [Windsurf Cascade Skills](https://docs.windsurf.com/windsurf/cascade/skills).
