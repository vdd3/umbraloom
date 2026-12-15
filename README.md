# Umbraloom

Umbraloom 是一个面向编码代理的需求交付流程与长期记忆工具。它的目标是从产品原型和需求讨论开始介入，持续记录会议与文档，产出每个阶段的说明书，并按照说明书完成“先框架、后填充”的代码交付。

> 当前状态：**P5 — 阶段工作流、门控、先框架后填充与任意阶段回灌已实现**。本地监听与外部连接器仍在规划中。

## 文档

- [仓库文档](docs/README.md)
- [Core、Index 与项目](docs/core-and-index.md)
- [Delivery、规格与 Change](docs/delivery-and-change.md)
- [阶段工作流](docs/stage-workflow.md)
- [模块、能力与版本固定](docs/modules.md)
- [宿主适配与语义 skill](docs/hosts-and-skills.md)
- [架构决策记录](docs/adr/)
- [路线图](ROADMAP.md)
- [English README](README.en.md)

## 示例

- [示例目录](examples/README.md)（随功能阶段补充）

## 项目结构

```text
.
├── packages/
│   ├── engine/     # 内核、Core/Index、Delivery/Change、阶段工作流、模块系统、存储与项目注册
│   ├── hosts/      # Claude Code / Codex / Qoder / DeepSeek Harness 宿主适配
│   ├── cli/        # umbraloom 命令行入口与组合根
│   └── test-kit/   # 测试替身与临时目录工具
├── docs/           # 文档与架构决策记录
├── examples/       # 示例（后续补充）
└── .github/        # CI、发布与社区模板
```

## 技术架构

- **Engine**：Core/Index、folder 存储后端、文件锁、项目指针、Delivery、版本化规格、Change 状态机、阶段工作流与门控、事件/追溯日志、本机模块仓库、能力清单与版本固定；
- **Hosts**：Claude Code、Codex、Qoder 与 DeepSeek Harness 的项目级命令、语义 skill 导出和集成状态管理；
- **CLI**：命令注册、上下文解析、参数解析与依赖组合；
- **Test kit**：`FakeClock`、`SequentialIdGenerator` 和 `createTempDirectory`；
- 后续阶段会加入监听连接器和模块目录。

具体数据格式与边界参见 [docs/](docs/README.md)。

## 当前已实现

### P1：Core、Index 与项目

- 本机 Index：`UMBRALOOM_HOME/index.yaml`，默认位置为 `~/.umbraloom/index.yaml`；
- 个人 Core 与团队 Core，使用 folder 后端，不依赖 Git；
- 创建、加入、切换和列出 Core；
- 项目挂载、项目指针 `.umbraloom/project.yaml`、Core 侧项目记录和向上查找；
- 共享目录文件锁与冲突超时错误。

### P2：Delivery、规格与 Change

- Delivery 绑定一个或多个项目，支持 `active` / `archived` 状态；
- 规格支持 delivery 作用域与 project 作用域，按版本保存完整快照；`kind: requirement` 表示需求条目；
- Change 状态机：`proposed → approved → applied → verified → archived`；
- 审批绑定内容哈希，归档时校验 `baseVersion` 并合并多个规格；
- 变更可覆盖 Delivery 共享规格和多个项目规格；
- 任务与证据引用可保存在 Change 中，并通过 `change show` 查看；
- 追加式事件日志与追溯链接；归档后可从规格版本查看来源 Change；
- 本地交付选择按 **Core + Project** 保存，支持新交付自动选中、归档失效清理；
- CLI：`delivery create/list/use/archive`、`change create/list/show/approve/apply/verify/archive`、`spec list/show`、`status`。

Change 文件、审批哈希、事件/追溯和本地选择格式详见 [docs/delivery-and-change.md](docs/delivery-and-change.md)。

### P3：模块系统、能力清单与版本固定

- 本机模块仓库：`$UMBRALOOM_HOME/modules/`，模块以 `module.yaml` 声明语义版本、类型与能力；
- 模块安装、启用、停用、移除与活动版本切换；能力清单只包含启用模块的活动版本；
- Delivery 的 `moduleVersions` 固定模块版本，支持 `pin` / `unpin` 并记录事件；
- 模块解析 API 按固定版本校验本机安装情况，供宿主集成使用；
- CLI：`module install/list/show/enable/disable/remove/capabilities/pin/unpin`、`delivery show`。

模块契约、仓库布局和版本固定语义详见 [docs/modules.md](docs/modules.md)。

### P4：宿主适配与语义 skill

- 新增 `@umbraloom/hosts` 包，提供 Claude Code、Codex、Qoder 与 DeepSeek Harness 的项目级宿主适配；
- 生成原生命令：Claude Code / Qoder 使用 `/umbraloom:*` 命令，Codex 使用 `$umbraloom-*` skill，DeepSeek Harness 使用 `/umbraloom-*` skill；
- 语义 skill 模块必须提供合法的 `SKILL.md`；宿主安装只导出已启用模块，并优先使用当前 Delivery 的版本固定；
- 宿主集成状态保存在 `.umbraloom/hosts/<host>.yaml`，安装、刷新和移除只操作已管理的路径；
- CLI：`host list/install/status/remove`。

宿主文件布局、语义 skill 安装规则和当前边界详见 [docs/hosts-and-skills.md](docs/hosts-and-skills.md)。

### P5：阶段工作流、门控与回灌

- Delivery 默认按 `requirements → design → framework → fill → verify` 推进；每个阶段通过 `specKind` 绑定说明书，默认使用 `requirement`、`design`、`framework`、`implementation`、`verification`；
- `framework` 始终先于 `fill`，实现“先框架、后填充”；阶段状态为 `pending` / `active` / `done`，同一时间只有一个 active 阶段；
- 阶段门控检查之前阶段均已完成、当前阶段的说明书存在，且相关 Change 全部归档；阻塞信息直接显示缺失的 spec 或未归档的 change；
- `stage next` 由用户手动推进；`stage reopen <stage-id>` 可从任意已完成阶段回灌，并重置该阶段及之后阶段的完成状态；
- 阶段状态保存在 Delivery 的 `workflow.yaml`，并追加 `stage.completed` / `stage.reopened` 事件；
- CLI：`stage list/show/next/reopen`，`status` 同时显示当前阶段；宿主命令新增 `stage`、`advance`、`reopen`。

阶段说明书、门控与回灌语义详见 [docs/stage-workflow.md](docs/stage-workflow.md)。

## 安装与运行

通过 npm 安装：

```bash
npm install -g @umbraloom/cli
umbraloom init --mode personal --name Personal
umbraloom project add
umbraloom core list
umbraloom doctor
```

也可以从源码构建：

```bash
pnpm install
pnpm build
```

从源码运行时，使用 `node packages/cli/dist/index.js` 代替示例中的 `umbraloom`。

P2 交付流程示例（假设 `backend`、`frontend` 两个项目已经挂载）：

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

`change.yaml` 的格式和完整说明见 [docs/delivery-and-change.md](docs/delivery-and-change.md)。

P3 模块与版本固定示例：

```bash
umbraloom module install ./modules/order-skill
umbraloom module list
umbraloom module capabilities
umbraloom module pin order-skill 0.1.0
umbraloom delivery show order-refunds
```

P4 宿主集成示例：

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

P5 阶段流程示例：

```bash
umbraloom stage list
umbraloom stage show
umbraloom stage next
umbraloom stage reopen <stage-id>
```

阶段说明书的创建、门控和回灌示例见 [docs/stage-workflow.md](docs/stage-workflow.md)。

从源码运行构建产物时，生成的宿主命令调用 `umbraloom` 可执行文件；需要把构建后的 CLI 加入 `PATH`，或直接使用 npm 安装的全局命令。

团队 Core 示例：

```bash
umbraloom init --mode team --name Acme --location /path/to/shared-core
umbraloom core join /path/to/shared-core
umbraloom project add --core acme
```

日常检查：

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
```

## 规划中

- 本地目录与收件箱监听（P6）；
- 语雀、飞书、钉钉和腾讯会议连接器（P7）；
- 模块目录与可选远端后端（P8）。

## 扩展开发

P3 的模块契约与本机模块仓库、P4 的内置宿主适配器、P5 的阶段工作流已经提供。监听连接器和模块目录会在后续阶段加入；相关公共契约和开发指南会随阶段同步到 `docs/`。

## 贡献指南

请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。参与前也请查看 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)、[SECURITY.md](SECURITY.md) 和 [SUPPORT.md](SUPPORT.md)。

## 许可证

[Apache License 2.0](LICENSE)

## 联系方式

- GitHub Issues：<https://github.com/vdd3/umbraloom/issues>
- 架构讨论与提案：通过 Issue 或 Pull Request 提交

## 致谢

- [OpenSpec](https://github.com/Fission-AI/OpenSpec)：规格驱动变更流程的启发；
- [dyna-guard](https://github.com/vdd3/dyna-guard)：开源仓库结构与双语 README 的参考。
