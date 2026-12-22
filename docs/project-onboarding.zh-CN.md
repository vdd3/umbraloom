# 项目加入与交付归档

[English](project-onboarding.md) | 简体中文

Delivery 在活动期间可以加入项目。新加入的项目必须理解正在进行的工作，并通过提案补齐自己缺失的 Spec。Core 把这些工作表示为 onboarding 任务；宿主 Agent 生成语义提案，用户应用提案。

## 添加项目

```bash
umbraloom delivery add-project order-refunds analytics
```

项目必须已经在 Core 中注册。添加项目会做三件事：

1. 在活动 Delivery 上记录该项目，并发出 `delivery.project-added`。
2. 读取 Delivery 的阶段模板和推荐 Spec 类型。
3. 为项目尚不存在的推荐类型创建项目范围 onboarding 任务。

没有需要重置的当前阶段或阶段位置。项目获得自己的 onboarding 工作，而 Delivery 的共享 Spec 仍然是共同上下文。

## 任务生成

对于 Delivery 阶段模板中的每个阶段，Core 检查项目的项目范围 Spec：

- `specKindMode: all`：每个缺失的推荐类型创建一个任务；
- `specKindMode: any`：当项目不存在任何候选类型时创建一个任务。

每个任务记录：

- `deliveryId`、`projectId` 和目标 `stageId`；
- `specKinds` 和 `specKindMode`；
- `kind: project-onboarding`；
- `open` 状态、标题和描述。

Delivery 范围的 Spec 本身不满足项目 onboarding。它们提供共享上下文，但新项目仍然需要覆盖自身项目范围 Spec 的任务。

Core 会发出 `delivery.project-onboarded`，包含项目、生成任务的阶段 ID 和生成的任务 ID。任务创建会发出 `task.created`。Onboarding 任务是建议信息，不会阻塞阶段变更或归档。

## 宿主工作流

Onboarding 任务是给宿主 Agent 的提示，不是自动生成的 Spec：

1. 宿主运行 `umbraloom task list`、`umbraloom source list` 和 `umbraloom spec list`。
2. 它使用已有来源和 Spec 理解新项目，并起草缺失 Spec 的提案。
3. 用户应用提案。
4. 宿主使用自己的工具实现或记录所需结果。
5. 用户验证 Change。`umbraloom change verify` 会把提案合并进 Spec。
6. 宿主完成对应任务。

不会自动应用任何提案。`change apply` 和 `change verify` 仍然由用户触发。

## 任务命令

```bash
umbraloom task list
umbraloom task list --status open
umbraloom task list --project analytics
umbraloom task show <task-id>
umbraloom task complete <task-id>
umbraloom task cancel <task-id>
```

任务保存在 `tasks/<task-id>/task.yaml`。它们独立于 Change 内部的活动 `tasks` 计划。Change 任务描述该 Change 的实现工作，可以根据用户反馈修订；Core 任务描述可以独立于提案跟踪的交付工作。

## Delivery 归档

`umbraloom delivery archive` 是已完成需求的最终动作。只有满足以下条件才会成功：

- Delivery 中每个 Change 都已合并；
- 没有开放的 onboarding 任务。

过期 Spec 会被报告，但不会阻塞归档。阶段模板没有完成状态。

归档后：

- Delivery 状态变为 `archived`；
- 所有来源、快照、Spec、Change、事件、追溯和任务继续保留在 Core 中；
- 指向该 Delivery 的活动 Delivery 选择会被清除；
- 该 Delivery 不能再添加新的 Change、来源或项目。

归档后的 Delivery 是 Core 对已完成需求的记录，必须保持可读和可追溯。

```bash
umbraloom status
umbraloom stage list
umbraloom change list
umbraloom task list
umbraloom delivery archive order-refunds -n "Refund requirement completed."
```

可选的 `--note` 保存为 `archiveNote`，是完成摘要，不是审批或签核记录。部分完成的 Delivery 不能归档。如果归档命令返回 `DELIVERY_INCOMPLETE`，hint 会列出需要先解决的未合并 Change 或未完成任务。
