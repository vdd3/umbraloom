# Umbraloom

Umbraloom 是一个面向编码代理的需求交付流程与长期记忆工具。它的目标是从产品原型和需求讨论开始介入，持续记录会议与文档，产出每个阶段的说明书，并按照说明书完成“先框架、后填充”的代码交付。

> 当前状态：**P1 — Core、Index 与项目挂载基础已实现**。P2 及之后的交付流程、模块系统和监听能力仍在规划中。

## 文档

- [仓库文档](docs/README.md)
- [Core、Index 与项目](docs/core-and-index.md)
- [架构决策记录](docs/adr/)
- [路线图](ROADMAP.md)
- [English README](README.en.md)

## 示例

- [示例目录](examples/README.md)（随功能阶段补充）

## 项目结构

```text
.
├── packages/
│   ├── engine/     # 内核、Core/Index、存储与项目注册
│   ├── cli/        # umbraloom 命令行入口与组合根
│   └── test-kit/   # 测试替身与临时目录工具
├── docs/           # 文档与架构决策记录
├── examples/       # 示例（后续补充）
└── .github/        # CI、发布与社区模板
```

## 技术架构

- **Engine**：Index/Core 文件模型、folder 存储后端、文件锁、项目注册与项目指针；
- **CLI**：负责命令注册、参数解析与依赖组合；
- **Test kit**：提供 `FakeClock`、`SequentialIdGenerator` 和 `createTempDirectory`；
- 后续阶段会加入 Delivery/Change 内核、模块系统、阶段流程、语义 skill 和监听连接器。

具体数据格式与边界参见 [docs/core-and-index.md](docs/core-and-index.md)。

## 当前已实现（P1）

- 本机 Index：`UMBRALOOM_HOME/index.yaml`，默认位置为 `~/.umbraloom/index.yaml`；
- 个人 Core 与团队 Core，两种模式都使用 folder 存储后端，不依赖 Git；
- 创建 Core、加入已有 Core、切换默认 Core；
- 将项目挂载到 Core，写入项目指针 `.umbraloom/project.yaml` 并维护 Core 侧项目记录；
- 从项目内的任意子目录向上查找项目指针；
- 基于共享目录的文件锁与冲突超时错误；
- CLI：`init`、`core join/use/list`、`project add/remove/list`、`doctor`。

一个项目指针长这样：

```yaml
schemaVersion: 1
coreId: personal
projectId: project-a
```

团队项目应提交 `.umbraloom/project.yaml`，让其他 checkout 使用同一个项目 ID。

## 安装与运行

P1 阶段尚未发布到 npm。在仓库内构建并运行：

```bash
pnpm install
pnpm build
node packages/cli/dist/index.js init --mode personal --name Personal
node packages/cli/dist/index.js project add
node packages/cli/dist/index.js core list
node packages/cli/dist/index.js doctor
```

团队 Core 示例：

```bash
node packages/cli/dist/index.js init --mode team --name Acme --location /path/to/shared-core
node packages/cli/dist/index.js core join /path/to/shared-core
node packages/cli/dist/index.js project add --core acme
```

日常检查：

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
```

## 规划中

- 跨会话的 Delivery/Change 记忆、规格版本与知识库；
- 模块系统、宿主适配和语义 skill；
- 阶段说明书、门控与“任意阶段补充”的回灌；
- 本地目录、语雀、飞书、钉钉和腾讯会议监听；
- 项目内切换交付上下文的可视化选择。

## 扩展开发

模块系统、语义 skill 和连接器会在后续阶段提供。相关公共契约和开发指南会随阶段同步到 `docs/`。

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
