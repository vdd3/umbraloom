# Umbraloom

**面向 Agent 的需求交付工具：Core 为基，Spec 为轴。**

[![CI](https://img.shields.io/github/actions/workflow/status/vdd3/umbraloom/ci.yml?branch=main&style=flat-square)](https://github.com/vdd3/umbraloom/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@umbraloom/cli?style=flat-square)](https://www.npmjs.com/package/@umbraloom/cli)
[![Node](https://img.shields.io/node/v/@umbraloom/cli?style=flat-square)](https://nodejs.org/)
[![License](https://img.shields.io/github/license/vdd3/umbraloom?style=flat-square)](LICENSE)

简体中文 | [English](README.en.md)

Umbraloom 是一个采用本地存储和显式同步的需求交付工具，面向能够使用文件、命令行和工具的 Agent。它把原型、会议和文档等来源记录为链接、元数据与快照，在 Core 中保存需求依据；版本化说明书（Spec）承载交付结构，Change 负责持续迭代，影响分析追踪需求变化如何传播。交付归档时，Agent 从代码、说明书和验证记录中提炼本次业务逻辑增量，并合并进 Core 的总体业务逻辑。我们把这种以 Core + Spec 驱动交付的方式称为 Structured Delivery Management（SDM）。

Agent 负责理解、生成与实现；Umbraloom 负责结构、变更传播和记忆。

## 它解决什么问题

- 上下文随会话结束而丢失，关键决策难以跨天、跨会话延续。
- 需求、系统分析、实现和验证分散在不同文档或对话中，变更缺少明确状态和追溯。
- 需求随时会变化，但需求说明书、设计说明书和测分往往缺少依赖关系，难以知道哪些文档需要跟着调整。
- 不同 Agent 各自维护流程，团队缺少统一的交付基线。

## 如何工作

一次交付由 Core 依据驱动：输入先成为 Core 中的来源、知识和证据，再生成需求、系统分析、实现和验证说明书；每次修改都以 Change 提出，由用户启动实现，验证后合并。需求可以在任何时点变化，依据关系会标出受影响的后续文档；代码可按“先框架、后填充”推进，但这只是建议。需求结束后归档整个交付，规格版本、事件和追溯链接留在 Core，成为下一轮补充的基线。首次使用项目时，Agent 会分析完整项目并建立业务逻辑基线；归档时按本次变更增量更新总体业务逻辑，下一次交付从最新业务逻辑开始。

![Umbraloom 交付闭环](docs/assets/readme/delivery-loop.png)

_Agent 把原型、会议和文档等输入转为 Core 依据；Core 依据驱动版本化说明书，Change 管理迭代，影响分析追踪下游；归档时从本次变更沉淀业务逻辑，业务逻辑、规格和知识继续保存在 Core 长期记忆中。_

## 核心能力

| 能力               | 说明                                                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core 依据          | 来源、快照、知识与证据保存在 Core 中，形成需求依据和长期交付记忆。                                                                                         |
| Spec 说明书        | 版本化说明书（Spec）记录 `basis`；`spec stale` 和 `spec impact` 追踪需求变化的下游影响。                                                                   |
| 业务逻辑           | Core 级、版本化的总体业务逻辑；首次使用从完整项目建立基线，归档时按 Delivery 增量合并；Knowledge 是其精简索引。                                            |
| 分支绑定           | 每个分支最多绑定一个 Delivery，一个 Delivery 可以绑定多个分支；`delivery use` 显式绑定，不自动猜测。                                                       |
| Change 迭代        | 以 `proposed → applied → verified → merged` 管理每次修改；计划按 Spec 拆分为可修订任务，可记录可选的验证证据，验证后自动合并到规格；需求可在任意时点变更。 |
| 长期记忆           | 规格版本、事件日志、追溯链接和知识条目持续保存在 Core 中；`knowledge` 支持候选、确认和废弃，`recall` 可跨归档 Delivery 检索复用。                          |
| Agent 集成         | 在用户级全局注册 12 个 Agent 的 commands 或 skills；`host init` 可为项目级 Agent 复制完整项目副本，`umbraloom-guide` 说明操作流程。                        |
| Core 同步          | 以同一逻辑 Core ID 建立本地 replica；支持共享目录和 Git transport 的整 Core 三方同步、单向下拉/推送，并由 Agent 在本地工作区合并冲突。                     |
| 阶段模板           | 默认提供 `requirements → system-analysis → framework → fill → verify` 的说明书类型建议；模板可随时调整，`framework-first` 是建议而非门控。                 |
| 来源               | 记录 Yuque、Git、本地文件等来源的链接、元数据、访问提示与文本快照；支持本地导入、目录监听。                                                                |
| 模块               | 本机模块仓库、能力清单和 Delivery 级版本固定；不再导出语义 skill。                                                                                         |
| 本地存储，显式同步 | 个人与团队 Core 使用 folder 后端，不强制依赖 Git；团队可以共享 Core 目录，也可以建立本地 replica 做显式同步。                                              |

## 快速开始

需要 Node.js 22.12 或更高版本。只需要安装 CLI，`@umbraloom/engine` 和 `@umbraloom/hosts` 会由 npm 自动安装。

### 核心命令

| 命令                                   | 作用                                           |
| -------------------------------------- | ---------------------------------------------- |
| `umbraloom host install <agent>`       | 在用户级全局注册 Agent 命令与 capability skill |
| `umbraloom init -p`                    | 初始化个人 Core                                |
| `umbraloom project add`                | 将当前项目附加到 Core                          |
| `umbraloom business show`              | 查看最新总体业务逻辑                           |
| `umbraloom delivery create "<name>"`   | 创建 Delivery                                  |
| `umbraloom delivery use <delivery-id>` | 将 Delivery 绑定到当前分支                     |
| `umbraloom spec list -d <delivery-id>` | 查看当前 Spec                                  |
| `umbraloom change create -f <file>`    | 从 YAML 文件创建 Change                        |
| `umbraloom stage list`                 | 查看当前交付的阶段模板                         |
| `umbraloom status`                     | 查看当前 Core、项目、分支和绑定状态            |
| `umbraloom core path`                  | 查看当前 Core 的本地路径                       |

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

Windows 上推荐使用 PowerShell。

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

- 路径包含空格时使用单引号，例如 `umbraloom core join 'D:\Team\Umbraloom Core'`。
- 如果 `umbraloom` 无法识别，重新打开终端；仍然找不到时检查 npm 全局目录（通常是 `%APPDATA%\npm`）是否在 `PATH` 中，可用 `Get-Command umbraloom` 查看当前解析到的命令。
- 默认 home 是 `C:\Users\<name>\.umbraloom`。可用 `UMBRALOOM_HOME` 更换位置：
  ```powershell
  $env:UMBRALOOM_HOME = 'D:\umbraloom-home'
  umbraloom init -p
  ```
  Command Prompt 中对应 `set UMBRALOOM_HOME=D:\umbraloom-home`。
- CLI 和 Agent 应在同一环境中运行：Windows 原生 Agent 使用 Windows 终端；WSL 中的 Agent 在 WSL 内安装、运行 Umbraloom，并使用 Linux 路径。Git Bash 使用 `/c/...` 形式的路径。
- 如果 PowerShell 因执行策略拒绝 `npm`，使用 `npm.cmd install -g @umbraloom/cli`。

完整命令、参数和选项见 [完整命令参考](docs/commands.zh-CN.md)。

在 Agent 中可以运行 `/umbraloom:setup` 创建或加入 Core、附加当前项目、初始化业务逻辑并选择 Delivery；执行交付命令前遵循 `umbraloom-preflight` skill 检查上下文。常用参数提供短选项，例如 `init -p/-t`、`change create -f <path>`、`spec list -d <delivery-id>`；`umbraloom <command> --help` 会列出完整形式。说明书依赖、变更迭代和阶段模板见 [Core 驱动的迭代与阶段模板](docs/core-led-iteration.zh-CN.md)；业务逻辑模型和增量流程见 [业务逻辑](docs/business-logic.zh-CN.md)；Change 文件格式见 [Delivery、规格与 Change](docs/delivery-and-change.zh-CN.md)；来源与快照见 [来源](docs/sources.zh-CN.md)；本地 replica 与团队同步见 [Core 同步](docs/core-sync.zh-CN.md)。

## 支持的 Agent

已适配 12 个 Agent：Claude Code、Codex、Qoder、DeepSeek Harness、Cursor、GitHub Copilot CLI、Gemini CLI、Windsurf、OpenCode、Kiro、JetBrains Junie 和 Factory Droid。每个宿主的安装目录、调用方式和命令/技能差异见 [已适配 Agent](docs/supported-agents.zh-CN.md)。

如果项目级 Agent 看不到用户级命令或 skill，在项目内运行 `umbraloom host init --all` 或 `umbraloom host init <host-id>`，把完整的一套命令/技能复制到项目级；如果该 host 还没全局安装，CLI 会提示先执行 `umbraloom host install <host-id>`。

宿主安装的 `umbraloom-guide` skill 会告诉 Agent 如何检查上下文、初始化业务逻辑、绑定 Delivery、执行 Change 流程和归档。可用工作流命令包括 `setup`、`status`、`recall`、`stage`、`propose`、`apply`、`revise`、`verify`、`archive`。Agent 通过 CLI、capability skill 和本地 Core 文件读取上下文、计划、Spec、依据关系、来源、快照、知识和证据；宿主模型和安装规则见 [宿主适配与全局能力 skill](docs/hosts-and-skills.zh-CN.md)。

## 架构

![Umbraloom 架构](docs/assets/readme/architecture.png)

_CLI、全局 Agent 命令和 capability skill 通过结构化结果调用确定性引擎；端口层隔离存储、锁、Agent 和来源适配器；Core 保存交付状态、业务逻辑与长期记忆。_

- **Interaction**：CLI、全局 Agent 命令和 capability skill 构成 Agent 与 Umbraloom 的交互层。
- **Engine**：确定性的核心引擎，不调用模型；负责 Core/Index、Business Logic、Delivery、阶段模板、Spec 依据与影响、Change、来源与快照、任务、Memory/Trace、模块系统和分支绑定。
- **Ports & adapters**：`StorageProvider`、`LockManager`、Agent 与来源适配器提供稳定的扩展边界；远程来源由 Agent 现有工具访问。
- **Runtime & storage**：本机 Home 保存 Index、上下文和锁；Folder Core 保存交付、规格、变更和日志，可与团队共享。

## 文档

- [文档索引](docs/README.zh-CN.md)
- [完整命令参考](docs/commands.zh-CN.md)
- [Core、Index 与项目](docs/core-and-index.zh-CN.md)
- [Delivery、规格与 Change](docs/delivery-and-change.zh-CN.md)
- [Core 驱动的迭代与阶段模板](docs/core-led-iteration.zh-CN.md)
- [业务逻辑](docs/business-logic.zh-CN.md)
- [来源](docs/sources.zh-CN.md)
- [知识、召回与证据](docs/memory-and-recall.zh-CN.md)
- [项目加入与交付归档](docs/project-onboarding.zh-CN.md)
- [模块、能力与版本固定](docs/modules.zh-CN.md)
- [宿主适配与全局能力 skill](docs/hosts-and-skills.zh-CN.md)
- [已适配 Agent](docs/supported-agents.zh-CN.md)
- [内置能力 skill](skills/README.zh-CN.md)
- [Core 同步](docs/core-sync.zh-CN.md)
- [架构决策记录](docs/adr/)
- [English README](README.en.md)

## 开发与贡献

从源码构建和测试：

```bash
pnpm install
pnpm build
pnpm test
```

从源码运行时，使用 `node packages/cli/dist/index.js` 代替 `umbraloom`。参与贡献前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)、[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)、[SECURITY.md](SECURITY.md) 和 [SUPPORT.md](SUPPORT.md)。问题与建议请通过 [GitHub Issues](https://github.com/vdd3/umbraloom/issues) 提交。

## 许可证

[Apache License 2.0](LICENSE)

## 致谢

- [OpenSpec](https://github.com/Fission-AI/OpenSpec)：规范驱动变更流程的启发。
