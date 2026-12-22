# 已适配 Agent

[English](supported-agents.md) | 简体中文

Umbraloom 为以下 Agent 安装用户级集成。每台机器运行一次 `umbraloom host install <host-id>`，不需要 Core 或项目。对于看不到用户级命令或 skill 的项目级 Agent，请在全局安装后，于项目内运行 `umbraloom host init <host-id>`（或 `--all`）。

共享的 `umbraloom-guide` skill 是直接使用的 Agent 的入口。它会告诉 Agent 何时运行 `umbraloom status`、初始化项目、绑定 Delivery、读取业务逻辑、执行 Change 生命周期，并在归档前更新业务逻辑。如果宿主有原生命令面，工作流动作会安装为宿主原生命令；否则安装为名为 `umbraloom-<command>` 的命令型 skill。

## 已支持的宿主

| Host ID            | Agent              | 集成面                        | 用户级目录                                         | 项目级目录                                     |
| ------------------ | ------------------ | ----------------------------- | -------------------------------------------------- | ---------------------------------------------- |
| `claude-code`      | Claude Code        | Commands 和 capability skills | `~/.claude/commands/umbraloom`, `~/.claude/skills` | `.claude/commands/umbraloom`, `.claude/skills` |
| `codex`            | Codex              | 工作流和 capability skills    | `~/.agents/skills`                                 | `.agents/skills`                               |
| `qoder`            | Qoder              | Commands 和 capability skills | `~/.qoder/commands/umbraloom`, `~/.qoder/skills`   | `.qoder/commands/umbraloom`, `.qoder/skills`   |
| `deepseek-harness` | DeepSeek Harness   | 工作流和 capability skills    | `~/.dsh/skills`                                    | `.dsh/skills`                                  |
| `cursor`           | Cursor             | Skills                        | `~/.cursor/skills`                                 | `.cursor/skills`                               |
| `copilot-cli`      | GitHub Copilot CLI | Skills                        | `~/.copilot/skills`                                | `.github/skills`                               |
| `gemini-cli`       | Gemini CLI         | Skills                        | `~/.gemini/skills`                                 | `.gemini/skills`                               |
| `windsurf`         | Windsurf           | Skills                        | `~/.codeium/windsurf/skills`                       | `.windsurf/skills`                             |
| `opencode`         | OpenCode           | Skills                        | `~/.config/opencode/skills`                        | `.opencode/skills`                             |
| `kiro`             | Kiro               | Skills                        | `~/.kiro/skills`                                   | `.kiro/skills`                                 |
| `junie`            | JetBrains Junie    | Skills                        | `~/.junie/skills`                                  | `.junie/skills`                                |
| `factory-droid`    | Factory Droid      | Skills                        | `~/.factory/skills`                                | `.factory/skills`                              |

在 Windows 上，这些路径解析到 `%USERPROFILE%` 下。对于只有 skill 面的宿主，安装的 skill 集合包含 `umbraloom-guide`、capability skill 以及 `umbraloom-<command>` 工作流 skill。

## 如何使用已适配的 Agent

```bash
npm install -g @umbraloom/cli
umbraloom host install cursor
# 或替换为表格中的其他 Host ID
```

在项目内，当项目级 Agent 看不到用户级文件时，将同样的宿主内容镜像到项目级：

```bash
umbraloom host init cursor
# 或处理所有已全局安装的宿主
umbraloom host init --all
# 初始化 Core 时的便捷方式
umbraloom init -p --host cursor
```

`host init` 会复制完整的工作流与 capability skill 集合，而不是只放一个 guide 占位文件。它会把项目级状态记录在 `.umbraloom/hosts/<host-id>.yaml`。如果宿主尚未全局安装，命令会停止并提示先运行 `umbraloom host install <host-id>`。项目级内容与全局状态分离；`host init` 可以刷新它，并拒绝覆盖未托管文件。

在仓库中打开 Agent，并要求它使用 Umbraloom，例如：

```text
Use Umbraloom for this project. Run the preflight check and tell me what is missing.
```

`umbraloom-guide` skill 会引导 Agent：

1. 运行 `umbraloom status` 和 `umbraloom-preflight`；
2. 缺少 Core 或项目时完成 setup；
3. 初始化项目的业务逻辑基线；
4. 选择当前分支绑定的 Delivery；
5. 执行 `propose → apply → revise → verify → archive` 工作流。

`umbraloom-preflight` 仍然是独立 skill，用于在每次操作前检查当前 Core、项目、Git 分支、绑定的 Delivery 和业务逻辑。

## 调用示例

| 宿主               | 显式调用                                |
| ------------------ | --------------------------------------- |
| Claude Code        | `/umbraloom:status`, `/umbraloom:setup` |
| Codex              | `$umbraloom-status`, `$umbraloom-setup` |
| Qoder              | `/umbraloom:status`, `/umbraloom:setup` |
| DeepSeek Harness   | `/umbraloom-status`, `/umbraloom-setup` |
| Kiro               | `/umbraloom-guide`, `/umbraloom-status` |
| GitHub Copilot CLI | `/umbraloom-guide`, `/umbraloom-status` |
| Factory Droid      | `/umbraloom-guide`, `/umbraloom-status` |

其他只有 skill 面的宿主会根据描述发现 skill，并在支持时提供 skill 选择器或 slash command 列表。`umbraloom-guide` 的描述允许 Agent 通过自然语言请求激活它。

## 本批次不包含的内容

本批次刻意不加入基于 IDE 扩展的宿主（例如 Cline、Roo Code、Kilo Code 或 Continue）、已被其他已支持宿主覆盖的 Agent（Qwen Code），或云端/远程 Agent（例如 Devin、Replit Agent、OpenHands Cloud）。项目级内容是同一宿主集成的副本，只通过 `host init` 管理；其他 Agent 仍不在范围内。

## 实现链接

- [宿主适配与全局能力 skill](hosts-and-skills.zh-CN.md)
- [业务逻辑](business-logic.zh-CN.md)
- [内置能力 skill](../skills/README.zh-CN.md)
- [架构决策：全局宿主注册](adr/0017-global-host-branch-binding-and-business-logic.md)

目录和原生命令面参考的公开宿主文档：[Kiro Skills](https://kiro.dev/docs/skills.md)、[OpenCode Skills](https://opencode.ai/docs/skills)、[Gemini CLI Skills](https://geminicli.com/docs/cli/skills.md)、[GitHub Copilot CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference)、[Factory Skills](https://docs.factory.com/harness/skills)、[Junie Agent Skills](https://junie.jetbrains.com/docs/agent-skills.html)、[Cursor Skills](https://cursor.com/docs/skills.md) 和 [Windsurf Cascade Skills](https://docs.windsurf.com/windsurf/cascade/skills)。
