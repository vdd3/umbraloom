# 业务逻辑

[English](business-logic.md) | 简体中文

业务逻辑是 Core 级的项目业务模型。它不是交付范围内的 Spec，也不是宿主 skill。它带有版本和项目归属，并通过以下方式更新：

- 一次性的项目基线；
- 已完成 Delivery 产生的增量业务逻辑 delta。

最新业务逻辑是下一次交付的业务上下文。

## 模型

每个 Core 有一份总体业务逻辑模型，每个版本保存在 `business/vNNNN.yaml`。

规则有稳定的 ID：

```yaml
id: refund-window
kind: rule
title: Refund window
content: Refunds are allowed within 14 days after delivery.
summary: Refund window is 14 days.
projectIds:
  - refund-service
```

`kind` 取值是 `rule`、`entity`、`process`、`invariant` 或 `term`。`projectIds` 标明规则所属项目；空数组表示 Core 级通用规则。

版本记录如下：

```yaml
schemaVersion: 1
version: 2
baseVersion: 1
source: delivery
deliveryId: order-refunds
projectIds:
  - refund-service
  - billing-service
createdAt: 2026-12-20T10:00:00.000Z
rules: []
```

`source` 在项目基线时为 `initialization`，在归档时增量为 `delivery`。`projectIds` 列出已纳入该模型的所有项目。

## Delta 格式

业务变更以 delta 应用，而不是整体替换模型。

```yaml
schemaVersion: 1
baseVersion: 1
source: delivery
deliveryId: order-refunds
projectIds:
  - refund-service
operations:
  - op: update
    ruleId: refund-window
    content: Refunds are allowed within 14 days after delivery.
    summary: Refund window is 14 days.
  - op: add
    rule:
      id: refund-audit
      kind: invariant
      title: Refund audit
      content: Partial refunds require an audit entry.
      summary: Partial refunds are audited.
      projectIds:
        - refund-service
  - op: remove
    ruleId: legacy-refund-threshold
```

- `add` 要求 `rule` ID 稳定且尚未使用。
- `update` 只修改提供的字段。
- `remove` 移除规则。
- `baseVersion` 必须与当前业务逻辑版本一致。仅当业务逻辑尚不存在时使用 `null`。
- 如果 baseVersion 冲突，重新读取当前版本并重新生成 delta。

所有 ID 只能使用小写字母、数字和连字符。

## 初始化

项目第一次使用时，宿主 Agent 分析完整项目代码库、已有 Spec 和文档，然后创建初始化 delta：

```yaml
schemaVersion: 1
baseVersion: null
source: initialization
deliveryId: null
projectIds:
  - refund-service
operations:
  - op: add
    rule:
      id: refund-window
      kind: rule
      title: Refund window
      content: Refunds are allowed within 7 days after delivery.
      summary: Refund window is 7 days.
      projectIds:
        - refund-service
```

使用以下命令应用：

```bash
umbraloom business apply --file .umbraloom/drafts/business-baseline.yaml
```

如果已有其他项目的总体业务逻辑，将 `baseVersion` 设置为当前版本，而不是 `null`。新项目的规则会加入总体模型。

初始化是宿主的语义任务。引擎只校验并保存 delta。

## 归档时增量

宿主 `archive` 工作流读取最新业务逻辑，分析 Delivery 的最终 Spec、代码变更、测试和证据，然后写入 `.umbraloom/drafts/` 下的 Delivery delta。它把 `source` 设为 `delivery`，并填写 `deliveryId`、`projectIds`，以及针对新增、修改或删除业务规则的操作。

```bash
umbraloom business apply --file .umbraloom/drafts/business-<delivery-id>.yaml
umbraloom delivery archive <delivery-id>
```

引擎检查 `baseVersion`，应用 delta，并记录新的业务逻辑版本。随后 Delivery 归档记录这次完成的交付。

## 读取最新业务逻辑

```bash
umbraloom business show
umbraloom business show --all
umbraloom business show --project refund-service
```

`show` 输出当前版本、项目和规则。在项目内，默认视图包含 Core 级规则以及归属于当前项目的规则；`--all` 显示完整总体模型；`--project` 选择其他项目视图。

preflight skill 会在交付工作前运行 `umbraloom business show`。宿主命令在规划和写入归档 delta 前也会读取最新业务逻辑。

## Knowledge 投影

每条规则的 `summary`（没有 summary 时使用 `content`）会投影为一条 confirmed 的 Core knowledge 条目，kind 为 `business`，并通过 `businessRuleId` 关联回规则。knowledge 条目提供简短、可搜索的规则视图；业务逻辑版本仍然是事实来源。

规则被删除后，其 knowledge 投影会被标记为 `superseded`。通过后续 delta 编辑业务逻辑会刷新投影。
