# Delivery、规格与 Change

[English](delivery-and-change.md) | 简体中文

交付内核保存 Delivery、版本化 Spec、Change 提案、任务、验证证据、事件、知识候选、追溯链接和本地 Delivery 选择。它不调用模型。宿主、阶段模板和来源使用这些确定性的基础能力。

使用 `npm install -g @umbraloom/cli` 安装 CLI；如果是构建产物，可在下文中用 `node packages/cli/dist/index.js` 替代 `umbraloom`。

除非命令另有说明，delivery、change、spec、stage、source 和 task 命令都作用于当前项目指针解析出的 Core；在项目外运行时则作用于默认 Core。

## Core 布局

Core 将 Delivery 数据与项目记录放在一起：

```text
<core>/
  core.yaml
  projects/
    <project-id>/project.yaml
  deliveries/
    <delivery-id>/
      delivery.yaml
      workflow.yaml              # 可选的自定义阶段模板
  sources/
    <source-id>/
      source.yaml
      v0001.yaml
  specs/
    <spec-id>/
      meta.yaml
      v0001.yaml
      v0002.yaml
  changes/
    <change-id>/change.yaml
  tasks/
    <task-id>/task.yaml
  evidence/
    <evidence-id>.yaml
  events/event-log.jsonl
  traces/links.jsonl
  knowledge/
    <entry-id>.yaml
  .locks/
```

Spec、Change、Source 和 Task 是 Core 级记录，它们的作用域决定归属哪个 Delivery 或项目。Delivery 的 `workflow.yaml` 保存自定义阶段模板；没有自定义文件时，默认模板由内存提供。参见 [Core 驱动的迭代与阶段模板](core-led-iteration.zh-CN.md)、[来源](sources.zh-CN.md) 和 [项目加入与交付归档](project-onboarding.zh-CN.md)。

## Delivery

Delivery 为一个或多个已在 Core 中注册的项目创建：

```yaml
schemaVersion: 1
id: order-refunds
name: Order refunds
projectIds:
  - backend
  - frontend
status: active
createdAt: '2026-03-01T10:00:00.000Z'
updatedAt: '2026-03-01T10:00:00.000Z'
moduleVersions: {}
```

- 状态是 `active` 或 `archived`。
- 创建后可以向活动 Delivery 添加项目；参见 [项目加入与交付归档](project-onboarding.zh-CN.md)。
- `moduleVersions` 为此 Delivery 固定已安装模块的版本；参见 [模块、能力与版本固定](modules.zh-CN.md)。
- Delivery 名称或显式 ID 会产生小写 slug。派生 ID 冲突时追加数字后缀；显式 ID 冲突会报错。
- Core 保存项目 ID，而不是本地检出路径。

命令：

```bash
umbraloom delivery create "Order refunds" --projects backend,frontend
umbraloom delivery create "Backend only"        # 仅当前项目
umbraloom delivery list                         # 当前项目的活动 Delivery
umbraloom delivery list --all                   # 包含已归档 Delivery
umbraloom delivery list --project backend       # 显式按项目过滤
umbraloom delivery show order-refunds           # 详情和固定模块
umbraloom delivery add-project order-refunds analytics
umbraloom delivery archive order-refunds -n "Refund requirement completed."
```

在项目内运行时，除非提供 `--projects`，`delivery create` 会包含当前项目。它不会选择或绑定 Delivery；请显式运行 `delivery use`。

`delivery archive` 是需求的最终完成动作。它要求所有 Change 都已合并，且没有未完成任务。过期 Spec 会被报告，但不会阻塞归档。可选的 `-n/--note` 会在 Delivery 上保存完成摘要，它不是审批门槛。Delivery 会连同所有来源、快照、Spec、Change、证据、事件、追溯和任务一起保留在 Core 中。

## Spec 与需求

Spec 是由 slug ID 标识的版本化文档：

- `title`、`kind` 和 `scope`；
- `scope` 可以是 Delivery（`type: delivery`, `deliveryId`）或项目（`type: project`, `projectId`）；
- `kind` 是自由字符串；常见类型包括 `requirement`、`system-analysis`、`framework`、`implementation`、`test-analysis` 和 `test-case`；
- 每个被接受的版本都以完整快照形式保存在 `specs/<id>/vNNNN.yaml`；
- `meta.yaml` 记录当前版本和作用域。

需求是 `kind: requirement` 的 Spec 项。产品需求、系统分析和测试分析都遵循同一套版本和 Change 规则。阶段模板推荐每个阶段对应的 Spec 类型，但不会门禁创建或更新。需求可以随时通过 Change 修订。

Spec 版本记录其 `basis`：它派生自哪些 Core 来源、knowledge、evidence 或上游 Spec 版本。验证 Change 时，引擎会把这些引用解析为具体的固定版本或修订。`spec stale` 和 `spec impact` 使用这些固定点报告受影响的 Spec。模型和 Change `basis` 语法见 [Core 驱动的迭代与阶段模板](core-led-iteration.zh-CN.md)。

Spec 没有独立的创建命令。Spec 通过合并包含 `action: add` 目标的 Change 创建，并通过 `action: update` 目标修改。命令：

```bash
umbraloom spec list
umbraloom spec list --kind requirement
umbraloom spec list --project backend
umbraloom spec show req-refunds
umbraloom spec show req-refunds --version 1
umbraloom spec stale --delivery order-refunds
umbraloom spec impact req-refunds
```

## Change

一个 Change 属于一个 Delivery，并经历：

```text
proposed → applied → verified → merged
```

- `proposed`：宿主或用户创建了 Change 提案。
- `applied`：用户接受了提案，开始实现。
- `verified`：实现已经检查。验证后通常会立即合并。
- `merged`：Spec 目标已应用到当前 Spec。`merged` 是终态。

没有单独的审批步骤。用户控制何时将提案推进到 `applied`；随后宿主 Agent 使用自己的工具执行实现。Core 会为每次状态转换记录时间、事件和追溯链接。

命令：

```bash
umbraloom change list
umbraloom change show add-refund-days
umbraloom change create --file change.yaml
umbraloom change apply add-refund-days
umbraloom change revise add-refund-days --file revision.yaml
umbraloom change evidence add-refund-days -s "Refund tests passed" --command "pnpm test"
umbraloom change verify add-refund-days
```

`change verify` 将 applied 的 Change 标记为 verified，并在同一操作中把目标合并进当前 Spec。成功验证最终状态为 `merged`，并同时发出 `change.verified` 和 `change.merged`。如果更新目标的 `baseVersion` 过期导致合并失败，Change 会保持 `verified`，Spec 不受影响；更新 Change 后可以重试验证。

Change 可以覆盖共享 Delivery Spec 和多个项目的 Spec。更新目标包含 `baseVersion`，在创建 Change 和合并时都会检查。Add 和 update 的 ID 必须唯一。Change 目标或任务不能引用 Delivery 之外的项目。

```yaml
title: Add refund days
description: Customers should have 30 days to request a refund.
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
  - action: update
    specId: req-refund-window
    baseVersion: 1
    content: Refund window is 30 calendar days.
```

更新目标如果省略 `basis`，会保留上一版本的依据；显式空列表会清空依据。验证时引用会解析为当前版本，包括同一 Change 更新上游 Spec 时的投影版本。

### 活动任务计划与修订

Change 的 `tasks` 是其实现计划。每个任务包含 `projectId`、`status`（`todo`、`doing`、`done`）、`specIds` 和 `evidence`。这些任务与 Change 一起保存，并通过 `change show` 显示。它们与项目 onboarding 的 `task` 记录不同：onboarding 任务覆盖缺失的项目 Spec，Change 任务覆盖活动 Change 的实现。

计划是活动清单，不是冻结合同。宿主可以在 `change apply` 后，根据 Change 的目标 Spec 和相关 Core 依据创建或完善计划。宿主读取 Spec，使用自己的推理拆分工作，为每个任务引用 Spec ID，并通过 `change revise` 记录结果。

`change revise` 接受包含 `title`、`description`、`targets` 或 `tasks` 任意子集的 YAML 文件。Targets 和 tasks 会作为完整列表替换；省略的字段保持不变。修订允许在 Change 为 `proposed`、`applied` 或 `verified` 时进行，在 merged 后会被拒绝。Core 会将每次修订记录为 `change.revised` 事件。它不会引入新的生命周期状态，也不需要重新 apply。

```yaml
tasks:
  - id: refund-window
    title: Implement the 30-day refund window
    projectId: backend
    status: doing
    specIds:
      - req-refunds
      - system-refunds
    evidence:
      - test:refund-window
  - id: refund-screen
    title: Update the refund screen
    projectId: frontend
    status: todo
    specIds:
      - req-refunds
    evidence: []
```

计划完整性是诊断信息，不是硬性门禁。`change show` 会报告：

- 没有被任何任务引用的目标 Spec；
- 仍处于 `todo` 或 `doing` 的任务；
- 总任务数和已完成任务数。

`change verify` 会打印这些警告，但仍会验证并合并当前目标。用户可以接受不完整计划、先修订，或以后再创建新 Change。Core 仍会强制执行结构正确性：目标作用域、重复 ID、`baseVersion` 校验和合并冲突。这遵循 [OpenSpec](https://github.com/Fission-AI/OpenSpec/blob/main/docs/editing-changes.md) 的活动产物模型：计划可以在工作进行中变化，Change 合并后的后续工作属于新的 Change。

### 验证证据

Evidence 是链接到 Delivery 和 Change 的可选审计材料：

```bash
umbraloom change evidence add-refund-days \
  -s "Refund API tests passed" \
  --command "pnpm test" \
  -u https://ci.example.test/runs/1
```

Evidence 记录保存 kind、摘要、可选命令/URL、时间戳和元数据。它们追加到 `evidence/<id>.yaml`，并发出 `evidence.recorded`。`change evidence` 允许在 Delivery 仍为 active 时为 merged Change 记录证据；已归档 Delivery 是只读的。

Evidence 从不阻塞 `change verify`。它记录测试命令、结果摘要、CI 链接和人工发现，用于审阅和后续召回。参见 [知识、召回与证据](memory-and-recall.zh-CN.md)。

## 项目 onboarding 任务

向活动 Delivery 添加项目时，会为已经到达的阶段中的必需 Spec 创建项目范围 onboarding 任务。任务保存在 `tasks/<task-id>/task.yaml`，通过以下命令管理：

```bash
umbraloom task list
umbraloom task list --status open
umbraloom task show <task-id>
umbraloom task complete <task-id>
umbraloom task cancel <task-id>
```

宿主 Agent 使用 Core 来源和 Spec 为这些任务创建提案；不会自动应用。参见 [项目加入与交付归档](project-onboarding.zh-CN.md)。

## 事件、追溯与知识

- `events/event-log.jsonl` 是追加式日志。事件包含 ID、类型、时间、可选 actor/delivery/change ID 和 payload。引擎暴露按 delivery、change 和 type 过滤的能力。
- `change.revised` 事件记录活动 Change 的 title、targets 或任务计划修改。
- Knowledge 事件是 `knowledge.added` 和 `knowledge.status-changed`；验证证据发出 `evidence.recorded`。
- `traces/links.jsonl` 是追加式链接日志。合并会添加 `change → spec`（`changes`）、`change → delivery`（`belongs-to`）和 `spec → project/delivery`（`scoped-to`）链接。来源也会添加 `source → project/delivery` 链接。
- `knowledge/<entry-id>.yaml` 保存 candidate、confirmed 和 superseded 条目，并带有来源事件 ID。引擎和 CLI 暴露添加、读取、列表、状态变更、知识浏览和召回。

这些记录可以通过引擎 API 查询。`change show` 还会打印 Change 的事件时间线和出站追溯链接。

## 本地 Delivery 选择

选择状态是本地机器状态，不是 Core 数据。它保存在：

```text
$UMBRALOOM_HOME/context.yaml
```

条目按 Core、项目和分支作用域保存；`projectId: null` 表示 Core 根，`branch: null` 表示非 Git 或 detached 上下文：

```yaml
schemaVersion: 1
selections:
  - coreId: personal
    projectId: backend
    branch: feat/refunds
    deliveryId: order-refunds
```

行为：

- 一条分支最多绑定一个 Delivery。一个 Delivery 可以绑定多条分支。
- `delivery list` 显示当前 Core 的活动 Delivery；在项目内运行时过滤到当前项目（除非提供 `--project`）。
- `delivery use <id>` 将包含当前项目的活动 Delivery（或在 Core 根使用任意活动 Delivery）绑定到当前分支。
- `delivery create` 从不选择或绑定 Delivery。用户选择后需显式运行 `delivery use`。
- 选择一个 Delivery 不会改变其他分支或项目。非 Git 目录或 detached HEAD 会解析为没有分支；不会猜测选择。
- 如果选中的 Delivery 已归档、不存在或不再包含当前项目，解析时清除过期选择。
- 归档 Delivery 会清除所有指向它的本地选择，跨分支生效。

`status` 输出当前 Core、项目、分支、绑定的 Delivery、业务逻辑版本、项目成员、阶段模板、Spec 数及过期数、按状态统计的 Change 数、来源数和未完成任务数。

## 锁与失败行为

- 对已有 Change 的操作使用 Delivery 级锁。
- 阶段模板变更使用相同的 Delivery 级锁；没有阶段转换或门禁。
- 验证在 Spec 锁下合并目标；写入版本前会再次校验目标。
- 创建 Change 时围绕唯一 ID 分配使用短锁。
- 事件和追溯日志在自己的锁下追加。
- 如果更新目标的 `baseVersion` 在合并时过期，合并以 `SPEC_VERSION_CONFLICT` 失败，Spec 不受影响，Change 保持 `verified`。
- Task 和 Source 写入使用各自的记录锁。

参见 [ADR 0005](adr/0005-delivery-change-and-selection.md)、[ADR 0008](adr/0008-stage-workflow.md)、[ADR 0009](adr/0009-sources-projects-and-mcp.md)、[ADR 0010](adr/0010-live-plan-revisions.md)、[ADR 0011](adr/0011-memory-recall-evidence-and-custom-plans.md)、[ADR 0012](adr/0012-remove-mcp-and-use-local-core.md)、[ADR 0015](adr/0015-core-led-iteration-and-stage-templates.md) 和 [Core 驱动的迭代与阶段模板](core-led-iteration.zh-CN.md)。
