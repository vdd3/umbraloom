# Umbraloom

**面向编码代理的需求交付流程与长期记忆系统。**

[![CI](https://img.shields.io/github/actions/workflow/status/vdd3/umbraloom/ci.yml?branch=main&style=flat-square)](https://github.com/vdd3/umbraloom/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@umbraloom/cli?style=flat-square)](https://www.npmjs.com/package/@umbraloom/cli)
[![Node](https://img.shields.io/node/v/@umbraloom/cli?style=flat-square)](https://nodejs.org/)
[![License](https://img.shields.io/github/license/vdd3/umbraloom?style=flat-square)](LICENSE)

简体中文 | [English](README.en.md)

Umbraloom 是一个本地优先的开源工具，为编码代理提供从需求到交付的持续工作流与长期记忆。它把原型、会议和文档等来源记录为链接、元数据与快照，整理为每个阶段的说明书，用 Change 管理每一次修改，按“先框架、后填充”的顺序完成代码交付，并将规格版本、事件、追溯关系和候选知识持续保存在 Core 中。

编码代理负责理解、生成与实现；Umbraloom 负责结构、门控和记忆。

## 它解决什么问题

- 上下文随会话结束而丢失，关键决策难以跨天、跨会话延续。
- 需求、系统分析、实现和验证分散在不同文档或对话中，变更缺少明确状态和追溯。
- 阶段之间容易跳步，难以稳定地坚持“先框架、后填充”。
- 不同编码代理各自维护流程，团队缺少统一的交付基线。

## 如何工作

一次交付围绕阶段说明书推进：输入被整理为当前阶段的说明书，每次修改都以 Change 提出，由用户启动实现，验证后合并；代码先完成框架和接口，再填充内容并验证；需求结束后归档整个交付，规格版本、事件和追溯链接留在 Core，成为下一轮补充的基线。

![Umbraloom 交付闭环](docs/assets/readme/delivery-loop.png)

_从原型、会议和文档等输入，到阶段说明书、Change、框架、填充与验证，最终在整个交付归档后沉淀为 Core 长期记忆。_

## 核心能力

| 能力             | 说明                                                                                                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 阶段工作流       | 默认按 `requirements → system-analysis → framework → fill → verify` 推进；`framework` 始终先于 `fill`；verify 需要测分或用例；阶段具备门控，可在开始前自定义计划，并支持从任意已完成阶段回灌。 |
| Change 控制      | 以 `proposed → applied → verified → merged` 管理每次修改；计划按 Spec 拆分为可修订任务，可记录可选的验证证据，验证后自动合并到规格；需求结束后归档整个 Delivery。                              |
| 来源             | 记录 Yuque、Git、本地文件等来源的链接、元数据、访问提示与文本快照；支持本地导入、目录监听。                                                                                                    |
| 长期记忆         | 规格版本、事件日志、追溯链接和知识条目持续保存在 Core 中；`knowledge` 支持候选、确认和废弃，`recall` 可跨归档 Delivery 检索复用。                                                              |
| 模块与语义 skill | 本机模块仓库、能力清单、Delivery 级版本固定，以及将启用模块导出到宿主项目。                                                                                                                    |
| 宿主集成         | 为 Claude Code、Codex、Qoder 和 DeepSeek Harness 生成项目级原生命令，并安装本地 Core 读取、记忆、交付和同步能力 skill。                                                                        |
| Core 同步        | 以同一逻辑 Core ID 建立本地 replica；支持共享目录和 Git transport 的整 Core 三方同步、单向下拉/推送，并由宿主 agent 在本地工作区合并冲突。                                                     |
| 本地优先         | 个人与团队 Core 使用 folder 后端，不强制依赖 Git；团队可以共享 Core 目录，也可以建立本地 replica 做显式同步。                                                                                  |

## 快速开始

只需要安装 CLI，`@umbraloom/engine` 和 `@umbraloom/hosts` 会由 npm 自动安装：

```bash
npm install -g @umbraloom/cli
```

初始化个人 Core 并创建一个交付：

```bash
umbraloom init -p
umbraloom project add
umbraloom delivery create "Order refunds"
umbraloom stage list
umbraloom host install claude-code
```

之后可以在 Claude Code 中运行 `/umbraloom:stage` 或 `/umbraloom:status` 继续工作。常用参数提供短选项，例如 `init -p/-t`、`change create -f <path>`、`spec list -d <delivery-id>`；`umbraloom <command> --help` 会列出完整形式。阶段说明书的创建、Change 文件格式和完整工作流见 [Delivery、规格与 Change](docs/delivery-and-change.md) 与 [阶段工作流](docs/stage-workflow.md)；来源与快照见 [来源](docs/sources.md)；本地 replica 与团队同步见 [Core 同步](docs/core-sync.md)。

## 支持的宿主

| 宿主             | 命令形式               | 示例               |
| ---------------- | ---------------------- | ------------------ |
| Claude Code      | `/umbraloom:<command>` | `/umbraloom:stage` |
| Codex            | `$umbraloom-<command>` | `$umbraloom-stage` |
| Qoder            | `/umbraloom:<command>` | `/umbraloom:stage` |
| DeepSeek Harness | `/umbraloom-<command>` | `/umbraloom-stage` |

可用命令包括 `status`、`recall`、`stage`、`advance`、`reopen`、`propose`、`apply`、`revise`、`verify`、`archive`。宿主通过 CLI、语义 skill 和本地 Core 文件读取上下文、计划、Spec、来源、快照、知识和证据；宿主文件布局和安装规则见 [宿主适配与语义 skill](docs/hosts-and-skills.md)。

## 系统架构

![Umbraloom 系统架构](docs/assets/readme/system-architecture.png)

_CLI 与宿主命令通过结构化结果调用确定性引擎；端口层隔离存储、锁、宿主和来源适配；Core 保存交付状态与长期记忆。_

- **Interaction**：CLI、宿主命令和语义 skill 构成代理与 Umbraloom 的交互层。
- **Engine**：确定性的核心引擎，不调用模型；负责 Core/Index、Delivery/Stage、Change、来源与快照、任务、Memory/Trace、模块系统和本地选择。
- **Ports & adapters**：`StorageProvider`、`LockManager`、宿主与来源适配器提供稳定的扩展边界；远程来源由宿主现有工具访问。
- **Runtime & storage**：本机 Home 保存 Index、上下文和锁；Folder Core 保存交付、规格、变更和日志，可与团队共享。

## 文档

- [文档索引](docs/README.md)
- [Core、Index 与项目](docs/core-and-index.md)
- [Delivery、规格与 Change](docs/delivery-and-change.md)
- [阶段工作流](docs/stage-workflow.md)
- [来源](docs/sources.md)
- [知识、召回与证据](docs/memory-and-recall.md)
- [项目加入与交付归档](docs/project-onboarding.md)
- [模块、能力与版本固定](docs/modules.md)
- [宿主适配与语义 skill](docs/hosts-and-skills.md)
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

- [OpenSpec](https://github.com/Fission-AI/OpenSpec)：规格驱动变更流程的启发。
