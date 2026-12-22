# Core、Index 与项目

[English](core-and-index.md) | 简体中文

Umbraloom 将**数据保存在哪里**与**哪些数据属于哪个工作单元**分开。

- **Index**：按用户保存的定位器，将 Core ID 映射到本地文件夹。
- **Core**：包含 Core manifest 和项目注册表的目录，类型是 `personal` 或 `team`。
- **项目指针**：项目检出目录中的一个小文件，将检出目录连接到某个 Core 和项目 ID。

以上都不要求使用 Git 仓库。folder 后端是 P1 唯一实现的后端。从这个版本开始，一个项目可以是 Umbraloom 意义上的项目，而不必是 Git 仓库。

## Index

本地 Index 位于：

```text
$UMBRALOOM_HOME/index.yaml
```

未设置 `UMBRALOOM_HOME` 时，目录默认为 `~/.umbraloom`。Index 是机器本地状态，不会与团队共享。它只包含定位条目；Core 名称和模式从各 Core 的 manifest 读取。

示例：

```yaml
schemaVersion: 1
defaultCoreId: personal
cores:
  - id: personal
    backend: folder
    location: C:/Users/you/.umbraloom/cores/personal
  - id: acme
    backend: folder
    location: //fileserver/umbraloom/acme
```

移除或丢失 Index 不会删除 Core 数据。参见下方的[恢复](#恢复)。

## Core

Core 是 Index 中注册位置上的目录，结构如下：

```text
<core>/
  core.yaml
  projects/
    <project-id>/
      project.yaml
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

delivery、spec、change、source、task、evidence、event、trace 和 knowledge 目录保存共享交付记录。关于它们的格式和生命周期，参见 [Delivery、规格与 Change](delivery-and-change.zh-CN.md)、[Core 驱动的迭代与阶段模板](core-led-iteration.zh-CN.md)、[来源](sources.zh-CN.md)、[知识、召回与证据](memory-and-recall.zh-CN.md) 和 [项目加入与交付归档](project-onboarding.zh-CN.md)。

`core.yaml`：

```yaml
schemaVersion: 1
id: personal
name: Personal
type: personal
createdAt: '2026-02-03T04:05:06.000Z'
```

- `type` 是 `personal` 或 `team`。
- 个人 Core 使用 `umbraloom init` 创建时，默认位于 `<UMBRALOOM_HOME>/cores/<id>`。
- 团队 Core 必须显式提供共享的 `-l/--location`。
- Core 不保存本地检出路径。这些路径属于本地 Index 和项目指针，因此团队 Core 可以被文件夹布局不同的机器共享。

## 项目指针

项目通过项目根目录下的 `.umbraloom/project.yaml` 附加到 Core：

```yaml
schemaVersion: 1
coreId: personal
projectId: project-a
```

项目指针和 Core 中的项目 ID 共同构成持久连接。对于团队项目，应提交该指针，让其他检出使用相同的项目 ID。Core 记录保存在 `projects/<project-id>/project.yaml`：

```yaml
schemaVersion: 1
id: project-a
name: project-a
createdAt: '2026-02-03T04:05:06.000Z'
```

项目查找会从当前目录向上搜索最近的 `.umbraloom/project.yaml`。因此，在已附加项目的子目录中运行命令，会解析到同一个项目。

`umbraloom project remove` 只移除本地指针。Core 中的项目记录会保留，因为它可能被其他检出或后续交付记录引用。

## 命令

在构建产物中运行时，用 `node packages/cli/dist/index.js` 替代 `umbraloom`。

```bash
# 个人 Core（默认位于 UMBRALOOM_HOME 下）
umbraloom init -p

# 共享目录中的团队 Core
umbraloom init -t -n Acme -l /path/to/shared-core

# 另一台机器直接加入同一个团队 Core
umbraloom core join /path/to/shared-core

# 或保留团队 Core 的本地 replica，用于显式的整 Core 同步
umbraloom core clone /path/to/shared-core
umbraloom core clone git@github.com:example/team-core.git --transport git
umbraloom core sync
umbraloom core sync --pull
umbraloom core sync --status

# 切换默认 Core
umbraloom core use acme

# 将当前项目附加到默认 Core，或指定 Core
umbraloom project add
umbraloom project add --core acme
umbraloom project add -c acme -i backend -n "Order backend"

# 查看状态并移除指针
umbraloom core list
umbraloom core path
umbraloom project list
umbraloom project remove
umbraloom doctor
```

`core path` 输出当前项目关联的 Core 本地目录。宿主可以用自己的文件工具以只读方式读取本地 Core 记录；写入仍然只能通过 CLI。已安装的 `umbraloom-core-access` capability skill 说明了目录布局和边界。

`core clone` 创建具有相同逻辑 Core ID 的本地 replica。`core sync` 让它与共享目录或 Git 远程保持同步；三方模型和冲突工作流见 [Core 同步](core-sync.zh-CN.md)。

## ID

ID 是小写 slug：小写字母、数字和连字符，以字母或数字开头，最长 64 个字符。

- Core ID 从 Core 名称派生，也可以通过 `--id` 指定。派生出的 Core ID 冲突会报错；请换一个名称或使用 `--id`。
- 项目 ID 从项目名称派生，也可以通过 `--id` 指定。派生出的项目 ID 冲突时会添加数字后缀（`project-2`、`project-3` 等）；显式 `--id` 冲突会报错。
- 非拉丁名称会回退为 `personal`、`team` 或 `project`；如果需要可读的 ID，请使用 `--id`。

## 锁

folder 后端在本地 Index 目录和每个 Core 目录下使用短生命周期的 `.locks/` 锁文件。修改项目注册表的操作会等待其他写入者；如果无法获得锁则会超时失败。操作完成后释放锁。

持有锁的进程被终止后可能留下锁文件。只有在确认没有 Umbraloom 命令正在使用该 Core 后，才应移除过期锁。

## 恢复

如果本地 Index 丢失，Core 数据和项目指针仍然存在。可通过以下命令重新注册已知 Core：

```bash
umbraloom core join <core-location>
```

如有需要，再用 `umbraloom core use <core-id-or-name>` 设置默认 Core。项目指针不包含机器相关位置，所以只要重新加入 Core，且该 Core 中仍有对应项目，项目指针就会重新生效。

如果 Core 位置缺失或无法访问，命令会报告受影响的 Core 和位置。请检查路径、重新加入 Core，或修复 Index 条目。
