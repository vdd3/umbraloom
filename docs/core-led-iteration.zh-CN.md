# Core 驱动的迭代与阶段模板

[English](core-led-iteration.md) | 简体中文

Umbraloom 是面向 AI Agent 的需求交付工具。它把 Core 内容作为持续需求的依据。Spec 是由该依据派生出的版本化产物，可以随时通过 Change 修订。我们把这种 Core + Spec 的交付模型称为 Structured Delivery Management（SDM）。阶段只是推荐文档类型和关注顺序的模板，不是状态机。

## 模型

```text
Core 依据
  来源 / 快照、知识、证据、约束
        │ basis 引用
        ▼
Spec 图
  requirement → system-analysis → framework → implementation
                    ↘ test-analysis → test-case
        │ Change 生命周期
        ▼
版本化 Spec 与影响
```

- 来源、知识和证据都是 Core 事实，不会因为切换阶段而失效。
- Spec 版本是产物，记录它从哪些 Core 事实和上游 Spec 版本派生。
- Change 是一次迭代，可以在任意时间更新需求、设计文档、测试，或同时更新多个目标。
- 合并 Change 会创建新的 Spec 版本，随后引擎报告受影响的下游 Spec。
- 引擎不会在语义上重写 Spec 内容；宿主 Agent 通过新的 Change 更新受影响的文档。

## 阶段模板

默认模板包含：

| 阶段              | 推荐类型                     | 模式  |
| ----------------- | ---------------------------- | ----- |
| `requirements`    | `requirement`                | `all` |
| `system-analysis` | `system-analysis`            | `all` |
| `framework`       | `framework`                  | `all` |
| `fill`            | `implementation`             | `all` |
| `verify`          | `test-analysis`, `test-case` | `any` |

模板描述推荐的 Spec 类型。它没有状态、没有活动阶段，也没有推进流程。`framework` 仍然作为默认建议排在 `fill` 之前，但引擎不会因此阻塞 Change。

活动 Delivery 可以随时设置自定义阶段模板：

```bash
umbraloom stage plan show
umbraloom stage plan set order-refunds -f plan.yaml
```

旧的 `deliveries/<id>/workflow.yaml` 文件如果包含阶段状态，仍然可读。它的状态字段会被忽略并当作模板处理；下一次写入模板时使用 schema version 3。旧 Core 中的阶段完成事件会作为历史保留在事件日志中。

## Spec 依据

Change 目标可以声明 `basis` 引用：

```yaml
targets:
  - action: add
    specId: req-refunds
    title: Refund requirements
    kind: requirement
    scope:
      type: delivery
      deliveryId: order-refunds
    content: Customers can request a refund within 30 days.
    basis:
      - type: source
        id: refund-brief
      - type: knowledge
        id: kn-refund-policy
      - type: evidence
        id: evd-test-run
```

支持的引用类型是 `spec`、`source`、`knowledge` 和 `evidence`。

验证时，引擎会把每个引用解析为具体版本固定点：

- `spec`：当前 Spec 版本；如果同一 Change 中另一个目标更新了该 Spec，则使用投影版本；
- `source`：当前来源快照版本；
- `knowledge`：当前 knowledge 修订；
- `evidence`：当前 evidence 修订。

更新 Spec 时如果省略 `basis`，则保留上一版本的依据；显式设为空列表会清空依据。Spec 不能把自己作为自己的依据。

固定点保存在 `specs/<id>/vNNNN.yaml` 的版本记录中：

```yaml
basis:
  - type: spec
    id: req-refunds
    version: 2
  - type: source
    id: refund-brief
    version: 1
  - type: knowledge
    id: kn-refund-policy
    revision: <content revision>
```

在此模型之前创建的 Spec，其依据为空。后续可以通过 Change 添加引用。

## 过期与影响

`umbraloom spec show <spec-id>` 报告所选版本的依据，以及每个引用是否仍然最新。

`umbraloom spec stale [--delivery <id>]` 列出当前 Spec 版本创建后其依据已经发生变化的 Spec。原因会指出发生变化的来源快照、knowledge 条目、evidence 或上游 Spec。

`umbraloom spec impact <spec-id>` 列出当前依赖该 Spec 的 Spec。直接依赖排在前，随后是带有路径的传递依赖。影响分析基于当前 Spec 版本；遍历过程中允许出现环。

过期是建议信息：

- `change verify` 在合并后会打印过期 Spec；
- 即使存在过期 Spec，Delivery 仍然可以归档；
- 没有阶段门禁、没有强制重入，也没有必须传播的要求。

宿主 Agent 应检查过期和受影响的 Spec，根据当前 Core 依据重新生成受影响内容，并通过 Change 记录更新。引擎不会自行编造设计或测试内容。

## 命令

```bash
# 查看模板和匹配的 Spec
umbraloom stage list
umbraloom stage show requirements
umbraloom stage plan show
umbraloom stage plan set order-refunds -f plan.yaml

# 查看依据和传播
umbraloom spec show req-refunds
umbraloom spec stale --delivery order-refunds
umbraloom spec impact req-refunds

# 迭代
umbraloom change create -f change.yaml
umbraloom change apply <change-id>
umbraloom change revise <change-id> -f revision.yaml
umbraloom change verify <change-id>
```

`stage next` 和 `stage reopen` 已移除。活动 Change 不会阻塞阶段模板变更，需求可以在实现进行中修订。Change 生命周期仍然是 `proposed → applied → verified → merged`。

## 归档

`umbraloom delivery archive` 仍然是最终完成动作。它要求 Delivery 中所有 Change 都已合并，且没有未完成任务。过期 Spec 会被报告，但不会阻塞归档。归档后的 Delivery 作为只读记忆保留在 Core 中。

## 宿主行为

`umbraloom-delivery` capability skill 和生成的宿主提示词会：

- 将阶段模板视为建议；
- 允许随时发起 Change；
- 起草 Change 时要求 `basis` 引用；
- 验证后查询 `spec stale` 和 `spec impact`；
- 归档时不要求阶段已完成。

相关决策见 [ADR 0015](adr/0015-core-led-iteration-and-stage-templates.md)，生成的宿主命令面见 [宿主适配与全局能力 skill](hosts-and-skills.zh-CN.md)。
