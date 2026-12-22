# 知识、召回与证据

[English](memory-and-recall.md) | 简体中文

已完成的 Delivery 会保留在 Core 中。P7 增加了让用户和宿主使用这些历史的能力：持久 knowledge 条目、跨 Delivery 召回、可选的验证 evidence，以及可选的 Delivery 完成备注。

Core 保持确定性，不内置向量数据库，也不调用模型。召回使用显式文本匹配；宿主 Agent 可以在语义上解释并排序返回记录。

## Knowledge

knowledge 条目是可以跨越单个 Delivery 长期存在的持久陈述：

```yaml
schemaVersion: 1
id: kn-12
kind: decision
title: Refund window
content: Refunds are allowed within 30 days of purchase.
status: confirmed
deliveryId: order-refunds
sourceEventIds:
  - evt-4
createdAt: '2026-03-01T10:00:00.000Z'
updatedAt: '2026-03-01T10:05:00.000Z'
```

- `kind` 是自由字符串，例如 `decision`、`glossary`、`constraint` 或 `note`。
- `status` 是 `candidate`、`confirmed` 或 `superseded`。
- `deliveryId` 可以为 null，表示 Core 级 knowledge。
- `sourceEventIds` 将 knowledge 条目关联到来源事件。
- 条目保存在 `knowledge/<id>.yaml`。

命令：

```bash
umbraloom knowledge add "Refund window" \
  --kind decision --core \
  --content "Refunds are allowed within 30 days."

umbraloom knowledge add "Meeting decision" \
  --kind decision -f meeting-decision.md

umbraloom knowledge list
umbraloom knowledge list -s confirmed -k decision
umbraloom knowledge show kn-12
umbraloom knowledge confirm kn-12
umbraloom knowledge supersede kn-12
```

`knowledge add` 默认使用当前分支绑定的 Delivery，并接受 `--delivery <id>` 或 `--core`。`--file` 和 `--content` 互斥。`knowledge list` 默认显示所有状态，除非被过滤。业务规则摘要会投影为 kind 为 `business` 的 Core knowledge 条目，并带有 `businessRuleId`；参见 [业务逻辑](business-logic.zh-CN.md)。

状态变更发出 `knowledge.status-changed`；新增发出 `knowledge.added`。candidate 条目保留供审阅，可以在召回时排除。

## 召回

`umbraloom recall <query>` 搜索需求记忆：

```bash
umbraloom recall "refund window"
umbraloom recall "refund window" --all
umbraloom recall "refund window" --candidates
umbraloom recall "refund window" --limit 10
```

默认召回搜索：

- 已归档 Delivery；
- 属于这些 Delivery 及其项目的 Spec；
- 这些 Delivery、其项目以及 Core 级来源；
- 所属 Delivery 已归档或作用域为 Core 级的 confirmed、未被 superseded 的 knowledge。

`--all` 包含 active Delivery 及其记录。`--candidates` 还包含 candidate knowledge。已被 superseded 的 knowledge 永远不会被召回返回；使用 `knowledge list --status superseded` 检查。

每个结果包含：

- `type`：`delivery`、`spec`、`source` 或 `knowledge`；
- `id` 和标题；
- 匹配文本的短摘录；
- 确定性分数以及 kind 或作用域等详情；
- 记录为 Delivery 范围时的直接 Delivery ID。

匹配是对标题、ID、内容、来源元数据/最新快照和 knowledge 内容进行大小写不敏感的 token 匹配。这是有意保持简单且可检查。宿主 Agent 决定哪些结果在语义上相关。

### 宿主访问

CLI 是支持的数据读写入口：

- `recall` 用于跨 Delivery 搜索；
- `knowledge list/show` 用于完整 knowledge 条目；
- `spec list/show` 用于 Spec；
- `source list/show` 用于来源元数据和快照；
- `change show` 用于 evidence。

能够读取本地 Core 目录的宿主可以把 knowledge 和 evidence 文件作为只读数据检查。团队 Core 的本地 replica 和同步模型见 [Core 同步](core-sync.zh-CN.md)。

## 验证证据

Evidence 是 Change 的可选审计材料，用于记录检查内容而不会变成验证门禁：

```bash
umbraloom change evidence add-refund-days \
  -s "Refund API tests passed" \
  --kind test \
  --command "pnpm test" \
  -u https://ci.example.test/runs/1
```

Evidence 字段为 `id`、`deliveryId`、`changeId`、`kind`、`summary`、`command`、`url`、`metadata` 和 `createdAt`，保存在 `evidence/<id>.yaml`。`change show` 会打印 Change 的证据；即使 evidence 缺失或不完整，`change verify` 仍会继续合并。

记录 evidence 时 Delivery 必须为 active。可以为已经 merged 的 Change 记录 evidence，但已归档 Delivery 是只读的，会拒绝新的 evidence。

## Delivery 完成备注

`delivery archive` 接受可选备注：

```bash
umbraloom delivery archive order-refunds -n "Refund requirement completed after verification."
```

备注作为 `archiveNote` 保存在 Delivery 上，并随 `delivery.archived` 发出。它是完成摘要，不是审批或签核记录。`delivery show` 会打印它。

## 边界

P7 不包含：

- 向量或 embedding 搜索；
- 从 Change、来源或对话中自动提取 knowledge；
- 后台 knowledge 提升；
- 外部来源自动化或连接器；
- 权限、审批或用户管理。

用户或宿主决定何时添加、确认、废弃 knowledge，或记录 evidence。Core 保存这些决定并使其可召回。

设计记录见 [ADR 0011](adr/0011-memory-recall-evidence-and-custom-plans.md)。
