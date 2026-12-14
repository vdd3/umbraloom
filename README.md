# Umbraloom

Umbraloom 是一个面向编码代理的需求交付流程与长期记忆工具。它的目标是从产品原型和需求讨论开始介入，持续记录会议与文档，产出每个阶段的说明书，并按照说明书完成“先框架、后填充”的代码交付。

> 当前状态：**P0 工程骨架**。当前仓库只包含工程骨架、CLI 入口、测试基础和开源基础设施；业务功能从 P1 开始实现。

## 文档

- [仓库文档](docs/README.md)
- [架构决策记录](docs/adr/)
- [路线图](ROADMAP.md)
- [English README](README.en.md)

## 示例

- [示例目录](examples/README.md)（随功能阶段补充）

## 项目结构

```text
.
├── packages/
│   ├── engine/     # 确定性的内核能力（后续阶段填充）
│   ├── cli/        # umbraloom 命令行入口与组合根
│   └── test-kit/   # 测试替身与临时目录工具
├── docs/           # 文档与架构决策记录
├── examples/       # 示例（后续补充）
└── .github/        # CI、发布与社区模板
```

## 技术架构

P0 阶段先确定工程边界和依赖方向：

- **Engine**：放置确定性逻辑、状态、校验与持久化；
- **CLI**：负责命令注册与依赖组合，不承载领域状态；
- **Test kit**：提供 `FakeClock`、`SequentialIdGenerator` 和 `createTempDirectory`；
- **后续阶段**：加入 Index、Core/Mode、Delivery/Project、模块系统、阶段流程、语义 skill 和监听连接器。

具体设计以 `docs/adr/` 和各阶段文档为准。

## 功能特性（规划）

- 跨会话、跨项目的长期需求交付记忆；
- 个人 Core 与团队 Core，二者通过本机 Index 定位；
- 类似 OpenSpec 的 `propose → apply → archive` 变更流程；
- 每个阶段的说明书、门控与“任意阶段补充”的回灌机制；
- 先框架后填充的代码交付；
- 可装卸的语义 skill、阶段流程和监听连接器；
- 从 CC、Codex 等项目内命令直接使用。

## 安装与运行

P0 阶段尚未发布到 npm。在仓库内验证：

```bash
pnpm install
pnpm build
node packages/cli/dist/index.js --help
```

日常检查：

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
```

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
