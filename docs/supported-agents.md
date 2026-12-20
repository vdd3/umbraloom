# Supported Agents

Umbraloom installs user-level integrations for the following agents. Run `umbraloom host install <host-id>` once per machine; no Core or project is required.

The shared `umbraloom-guide` skill is the entry point for direct-use Agents. It tells the Agent when to run `umbraloom status`, initialize a project, bind a Delivery, read Business Logic, follow a Change lifecycle, and update Business Logic before archive. Workflow actions are installed as native host commands where the host has a command surface, otherwise as command-style skills named `umbraloom-<command>`.

## Supported hosts

| Host ID            | Agent              | Integration surface            | User-level directory                               |
| ------------------ | ------------------ | ------------------------------ | -------------------------------------------------- |
| `claude-code`      | Claude Code        | Commands and capability skills | `~/.claude/commands/umbraloom`, `~/.claude/skills` |
| `codex`            | Codex              | Workflow and capability skills | `~/.agents/skills`                                 |
| `qoder`            | Qoder              | Commands and capability skills | `~/.qoder/commands/umbraloom`, `~/.qoder/skills`   |
| `deepseek-harness` | DeepSeek Harness   | Workflow and capability skills | `~/.dsh/skills`                                    |
| `cursor`           | Cursor             | Skills                         | `~/.cursor/skills`                                 |
| `copilot-cli`      | GitHub Copilot CLI | Skills                         | `~/.copilot/skills`                                |
| `gemini-cli`       | Gemini CLI         | Skills                         | `~/.gemini/skills`                                 |
| `windsurf`         | Windsurf           | Skills                         | `~/.codeium/windsurf/skills`                       |
| `opencode`         | OpenCode           | Skills                         | `~/.config/opencode/skills`                        |
| `kiro`             | Kiro               | Skills                         | `~/.kiro/skills`                                   |
| `junie`            | JetBrains Junie    | Skills                         | `~/.junie/skills`                                  |
| `factory-droid`    | Factory Droid      | Skills                         | `~/.factory/skills`                                |

On Windows these paths resolve under `%USERPROFILE%`. For hosts with only a skill surface, the installed skill set includes `umbraloom-guide`, the capability skills, and `umbraloom-<command>` workflow skills.

## How to use a supported Agent

```bash
npm install -g @umbraloom/cli
umbraloom host install cursor
# or another host ID from the table
```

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

This batch deliberately does not add IDE extension-based hosts (for example Cline, Roo Code, Kilo Code, or Continue), agents covered by another supported host (Qwen Code), or cloud/remote Agents such as Devin, Replit Agent, or OpenHands Cloud. Host integration remains user-level; project-level installation is not supported.

## Implementation links

- [Host adapters and global capability skills](hosts-and-skills.md)
- [Business Logic](business-logic.md)
- [Built-in skills](../skills/README.md)
- [Architecture decision: global host registration](../adr/0017-global-host-branch-binding-and-business-logic.md)

Public host documentation used for the directories and native command surfaces: [Kiro Skills](https://kiro.dev/docs/skills.md), [OpenCode Skills](https://opencode.ai/docs/skills), [Gemini CLI Skills](https://geminicli.com/docs/cli/skills.md), [GitHub Copilot CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference), [Factory Skills](https://docs.factory.com/harness/skills), [Junie Agent Skills](https://junie.jetbrains.com/docs/agent-skills.html), [Cursor Skills](https://cursor.com/docs/skills.md), and [Windsurf Cascade Skills](https://docs.windsurf.com/windsurf/cascade/skills).
