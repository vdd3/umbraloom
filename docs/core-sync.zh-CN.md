# Core 同步

[English](core-sync.md) | 简体中文

本地 Core 可以是团队 Core 的 replica。replica 使用相同的逻辑 Core ID；它不是第二个 Core，也没有独立身份。同步是显式的整 Core 同步，基于上一次成功同步的状态。

宿主 Agent 从不直接连接远程 Core，而是使用 `umbraloom` CLI 和 `umbraloom-sync` capability skill。

## 命令

```bash
# 在 $UMBRALOOM_HOME/cores/<core-id> 创建本地 replica
umbraloom core clone /path/to/team-core

# 使用本地裸 Git 仓库或 Git URL 作为远程
umbraloom core clone /path/to/team-core.git --transport git
umbraloom core clone git@github.com:example/team-core.git --transport git

# 整 Core 双向同步
umbraloom core sync

# 只刷新，或只推送
umbraloom core sync --pull
umbraloom core sync --push

# 查看 origin 和待处理的冲突工作区
umbraloom core sync --status

# 完成或放弃待处理冲突
umbraloom core sync --continue
umbraloom core sync --abort
```

`core clone` 接受 `--path <path>` 选择本地 replica 目录。一个 Core ID 在本地 Index 中只能注册一次；如果 ID 已注册，请克隆到新的本地 Index。`--transport` 会从 URL、`git@` 位置和 `.git` 路径推断；对于路径不以 `.git` 结尾的本地 Git 工作区，需要显式指定。

## 同步内容

同步覆盖整个 Core 文件夹：

- `core.yaml`
- projects、deliveries、specs、changes、sources 与 snapshots、tasks、evidence 和 knowledge
- event 和 trace 日志

它不包含仅本地使用的传输和进程状态：

- `.locks/`
- `.git/`
- 本地 Index、项目指针、Delivery 选择、模块仓库、宿主状态、草稿，以及同步状态和工作区

所有本地 Core 记录都可以被推送。不存在永久的“仅本地”标记。本地创建的记录在第一次同步推送前只存在于本地。

## 三方模型

同步会在 `$UMBRALOOM_HOME/sync/<core-id>/state.yaml` 中保存文件哈希基线。每次同步都会将基线与当前本地和远程快照比较：

- 一方修改了文件：把该方的版本复制到另一方；
- 双方把文件改成相同内容：没有冲突；
- 追加式 event 和 trace 日志在双方都有变化：按记录 ID 合并；
- 双方以不同方式修改同一文件：报告冲突并停止本次同步。

合并是文件级的。它不会对 Spec 或 knowledge 数据做语义解释；那属于宿主 Agent 在冲突工作区中的工作。

`--pull` 只应用远程变更并推进基线到远程快照，本地变更会保留到之后的 push。`--push` 只应用本地变更并推进基线到本地快照，远程变更会保留到之后的 pull。完整同步会把基线推进到合并后的快照。

## 冲突工作区

同步报告冲突时，会创建本地工作区：

```text
$UMBRALOOM_HOME/sync/<core-id>/conflicts/<sync-id>/
```

工作区包含：

- `manifest.yaml`，列出每个冲突路径以及 base、local 和 remote 是否包含该文件；
- 在相同 Core 相对路径下的冲突文件。

冲突文件使用标记：

```text
<<<<<<< local
local content
=======
remote content
>>>>>>> remote
```

通过保留最终内容并去除标记来解决每个文件。删除冲突文件表示将其解决为删除操作。不要直接编辑本地 Core 文件。

`core sync --continue` 会检查冲突创建后本地和远程 Core 是否发生变化，确认没有残留标记，应用已解决的冲突文件，并删除工作区。`core sync --abort` 会删除工作区，不应用任何内容。使用 `core sync --status` 查找工作区。单方向同步打开的冲突会记住 `--pull` 或 `--push`；`--continue` 会沿用相同方向。

## 传输方式

远程 origin 保存在同步状态中。

### Folder

包含 Core 文件的共享目录。读写直接使用该目录。该文件夹本身可以是 Git 工作区，但 `--transport folder` 会把它当作普通目录。

folder transport 依赖串行写入；避免同时对同一个共享 Core 运行两个同步。

### Git

一个默认分支根目录包含 Core 的 Git 仓库。Umbraloom 在 `$UMBRALOOM_HOME/sync/git/` 下维护本地缓存克隆，读取时 fetch 并重置缓存，写入时提交并推送。同步提交使用自动身份 `Umbraloom <umbraloom@localhost>`。Git 配置和凭据负责远程访问。

请使用裸仓库或托管的 Git 仓库。当前分支已被检出的非裸仓库通常会拒绝推送。

Git push 在远程出现非 fast-forward 更新时会失败，而不是覆盖远程。解决远程变更后请重新同步。

## 宿主方式

`umbraloom-sync` capability skill 随每个宿主集成一起安装。它会告诉宿主使用 `core sync --status` 查找工作区，只合并冲突文件，并在用户确认完成同步后运行 `core sync --continue`。宿主不会直接写入本地 Core。
