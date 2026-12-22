# 命令参考

[English](commands.md) | 简体中文

这是 Umbraloom CLI 的完整命令参考。macOS、Linux 和 Windows 的命令面相同；平台安装和路径示例见 [README](../README.md#快速开始)。

- `<value>` 表示必填，`[value]` 表示可选。
- 所有命令都支持 `-h, --help`；下面的选项表省略了这一项。
- 接受 Delivery 的选项在省略时默认使用当前 Git 分支绑定的 Delivery。
- 运行 `umbraloom <command> --help` 可查看与当前版本完全一致的运行时帮助。

## 命令概要

```text
umbraloom [options] [command]
```

全局选项：

- `-V, --version` — 输出版本号。
- `-h, --help` — 显示命令帮助。

## 命令总览

| 命令        | 作用                                             |
| ----------- | ------------------------------------------------ |
| `init`      | 初始化一个 Core。                                |
| `core`      | 管理 Core。                                      |
| `project`   | 管理项目。                                       |
| `module`    | 管理本机能力模块。                               |
| `business`  | 管理 Core 级业务逻辑。                           |
| `delivery`  | 管理 Delivery。                                  |
| `change`    | 管理 Change 提案和实现计划。                     |
| `spec`      | 查询当前 Spec。                                  |
| `stage`     | 查看并自定义交付阶段模板。                       |
| `source`    | 管理交付来源、链接和已捕获快照。                 |
| `task`      | 查看并完成交付任务。                             |
| `knowledge` | 管理持久需求知识。                               |
| `recall`    | 搜索归档 Delivery、Spec、来源和知识。            |
| `host`      | 管理全局宿主集成。                               |
| `status`    | 显示当前 Core、项目、分支、Delivery 和业务逻辑。 |
| `doctor`    | 检查本地 Index、Core 和项目指针。                |
| `help`      | 显示命令帮助。                                   |

## init

初始化一个 Core。

```text
umbraloom init [options]
```

| 选项                    | 说明                                                  |
| ----------------------- | ----------------------------------------------------- |
| `-m, --mode <mode>`     | Core 模式：`personal` 或 `team`（默认：`personal`）。 |
| `-p, --personal`        | 初始化个人 Core。                                     |
| `-t, --team`            | 初始化团队 Core。                                     |
| `-n, --name <name>`     | Core 名称。                                           |
| `-i, --id <id>`         | Core ID。                                             |
| `-l, --location <path>` | Core 目录。                                           |
| `--host <hostId>`       | 同时为已全局安装的宿主复制项目级 host 内容。          |

## core

管理 Core。

```text
umbraloom core [options] [command]
```

| 用法                       | 说明                                   |
| -------------------------- | -------------------------------------- |
| `join <location>`          | 从共享位置注册一个已有 Core。          |
| `clone [options] <remote>` | 创建远程 Core 的本地副本。             |
| `sync [options]`           | 将当前本地 Core 与其远程 origin 同步。 |
| `path`                     | 打印当前项目关联 Core 的本地路径。     |
| `use <core>`               | 按 ID 或名称设置默认 Core。            |
| `list`                     | 列出已注册的 Core。                    |

### `core clone <remote>`

| 选项                          | 说明                          |
| ----------------------------- | ----------------------------- |
| `-t, --transport <transport>` | 传输方式：`folder` 或 `git`。 |
| `-p, --path <path>`           | 本地副本目录。                |

### `core sync`

| 选项             | 说明                                   |
| ---------------- | -------------------------------------- |
| `-s, --status`   | 显示同步 origin 和待处理的冲突工作区。 |
| `-c, --continue` | 应用已解决的同步冲突文件。             |
| `-a, --abort`    | 丢弃待处理的同步冲突工作区。           |
| `--pull`         | 只从远程 Core 刷新，不推送本地变更。   |
| `--push`         | 只推送本地变更，不从远程 Core 刷新。   |

其他 `core` 子命令没有命令专属选项。

## project

管理项目。

```text
umbraloom project [options] [command]
```

| 用法                   | 说明                                    |
| ---------------------- | --------------------------------------- |
| `add [options] [path]` | 将项目附加到 Core。                     |
| `remove [path]`        | 解除项目指针；Core 中的项目记录会保留。 |
| `list [options]`       | 列出 Core 中的项目。                    |

### `project add [path]`

| 选项                | 说明             |
| ------------------- | ---------------- |
| `-c, --core <core>` | Core ID 或名称。 |
| `-n, --name <name>` | 项目名称。       |
| `-i, --id <id>`     | 项目 ID。        |

### `project list`

| 选项                | 说明             |
| ------------------- | ---------------- |
| `-c, --core <core>` | Core ID 或名称。 |

## module

管理本机能力模块。

```text
umbraloom module [options] [command]
```

| 用法                                 | 说明                                                |
| ------------------------------------ | --------------------------------------------------- |
| `install <path>`                     | 从本地目录安装模块到模块仓库。                      |
| `list`                               | 列出已安装模块、版本和启用状态。                    |
| `show <moduleId> [version]`          | 显示模块 manifest、已安装版本和能力。               |
| `enable <moduleId> [version]`        | 启用模块或切换其活动版本。                          |
| `disable <moduleId>`                 | 禁用模块但保留已安装版本。                          |
| `remove <moduleId> [version]`        | 删除一个已安装版本；未提供 version 时删除整个模块。 |
| `capabilities`                       | 列出已启用模块在当前活动版本下提供的能力。          |
| `pin [options] <moduleId> <version>` | 在 Delivery 上固定一个已安装模块版本。              |
| `unpin [options] <moduleId>`         | 从 Delivery 移除模块固定。                          |

### `module pin` 和 `module unpin`

| 选项                  | 说明                                             |
| --------------------- | ------------------------------------------------ |
| `-d, --delivery <id>` | Delivery ID（默认使用当前分支绑定的 Delivery）。 |

其他 `module` 子命令没有命令专属选项。

## business

管理 Core 级业务逻辑。增量格式和工作流见 [业务逻辑](business-logic.zh-CN.md)。

```text
umbraloom business [options] [command]
```

| 用法              | 说明                            |
| ----------------- | ------------------------------- |
| `show [options]`  | 显示当前总体业务逻辑。          |
| `apply [options]` | 将业务逻辑增量应用到当前 Core。 |

### `business show`

| 选项                 | 说明                                 |
| -------------------- | ------------------------------------ |
| `-a, --all`          | 显示所有规则，而不是当前项目视图。   |
| `-p, --project <id>` | 按项目 ID 过滤规则（默认当前项目）。 |

### `business apply`

| 选项                | 说明                    |
| ------------------- | ----------------------- |
| `-f, --file <path>` | YAML 业务逻辑增量文件。 |

## delivery

管理 Delivery。

```text
umbraloom delivery [options] [command]
```

| 用法                                   | 说明                                                 |
| -------------------------------------- | ---------------------------------------------------- |
| `create [options] <name>`              | 为一个或多个项目创建 Delivery，但不绑定分支。        |
| `list [options]`                       | 列出当前 Core 和项目上下文中的 Delivery。            |
| `show <deliveryId>`                    | 显示 Delivery 详情和固定的模块版本。                 |
| `use <deliveryId>`                     | 将 Delivery 绑定到当前 Core、项目和 Git 分支。       |
| `add-project <deliveryId> <projectId>` | 将项目加入活动 Delivery 并生成 onboarding 任务。     |
| `archive [options] <deliveryId>`       | 归档已完成的 Delivery 并清除该 Delivery 的本地选择。 |

### `delivery create <name>`

| 选项                   | 说明                |
| ---------------------- | ------------------- |
| `-p, --projects <ids>` | 逗号分隔的项目 ID。 |
| `-i, --id <id>`        | Delivery ID。       |

### `delivery list`

| 选项                 | 说明                    |
| -------------------- | ----------------------- |
| `-a, --all`          | 包含已归档的 Delivery。 |
| `-p, --project <id>` | 按项目 ID 过滤。        |

### `delivery archive <deliveryId>`

| 选项                | 说明             |
| ------------------- | ---------------- |
| `-n, --note <text>` | 可选的完成备注。 |

其他 `delivery` 子命令没有命令专属选项。

## change

管理 Change 提案和实现计划。

```text
umbraloom change [options] [command]
```

| 用法                            | 说明                                            |
| ------------------------------- | ----------------------------------------------- |
| `create [options]`              | 从 YAML Change 文件创建一个 proposed Change。   |
| `list [options]`                | 列出 Change。                                   |
| `show <changeId>`               | 显示 Change、其 Spec 目标和任务计划。           |
| `apply <changeId>`              | 将 proposed Change 标记为 applied，准备实现。   |
| `revise [options] <changeId>`   | 修改非 merged Change 的标题、目标或任务计划。   |
| `evidence [options] <changeId>` | 记录 Change 的可选验证证据。                    |
| `verify <changeId>`             | 验证 applied Change 并将其目标合并到当前 Spec。 |

### `change create`

| 选项                  | 说明                                             |
| --------------------- | ------------------------------------------------ |
| `-f, --file <path>`   | YAML Change 文件。                               |
| `-d, --delivery <id>` | Delivery ID（默认使用当前分支绑定的 Delivery）。 |
| `-i, --id <id>`       | Change ID。                                      |

### `change list`

| 选项                  | 说明                                             |
| --------------------- | ------------------------------------------------ |
| `-d, --delivery <id>` | Delivery ID（默认使用当前分支绑定的 Delivery）。 |

### `change revise <changeId>`

| 选项                | 说明            |
| ------------------- | --------------- |
| `-f, --file <path>` | YAML 修订文件。 |

### `change evidence <changeId>`

| 选项                      | 说明                       |
| ------------------------- | -------------------------- |
| `-s, --summary <text>`    | 验证结果摘要。             |
| `-k, --kind <kind>`       | 证据类型（默认：`test`）。 |
| `-c, --command <command>` | 验证命令。                 |
| `-u, --url <url>`         | 结果或 CI 链接。           |

其他 `change` 子命令没有命令专属选项。

## spec

查询当前 Spec。

```text
umbraloom spec [options] [command]
```

| 用法                      | 说明                                         |
| ------------------------- | -------------------------------------------- |
| `list [options]`          | 列出当前 Core 中的当前 Spec。                |
| `show [options] <specId>` | 显示一个 Spec 和选定版本。                   |
| `stale [options]`         | 列出 basis 在自身版本创建后发生变化的 Spec。 |
| `impact <specId>`         | 列出当前依赖某个 Spec 的 Spec。              |

### `spec list` 和 `spec stale`

| 选项                  | 说明                   |
| --------------------- | ---------------------- |
| `-k, --kind <kind>`   | 按 Spec 类型过滤。     |
| `-p, --project <id>`  | 按项目范围过滤。       |
| `-d, --delivery <id>` | 按所属 Delivery 过滤。 |

### `spec show <specId>`

| 选项                      | 说明          |
| ------------------------- | ------------- |
| `-v, --version <version>` | Spec 版本号。 |

## stage

查看并自定义交付阶段模板。阶段模板只是建议，不是门禁。

```text
umbraloom stage [options] [command]
```

| 用法                       | 说明                                                  |
| -------------------------- | ----------------------------------------------------- |
| `plan`                     | 查看或替换交付阶段模板。                              |
| `list [options]`           | 列出交付阶段模板及匹配的 Spec。                       |
| `show [options] [stageId]` | 显示一个阶段模板条目；未提供 stageId 时显示整个模板。 |

### `stage plan`

```text
umbraloom stage plan [options] [command]
```

| 用法                          | 说明                                       |
| ----------------------------- | ------------------------------------------ |
| `show [options] [deliveryId]` | 显示当前阶段模板中的阶段。                 |
| `set [options] [deliveryId]`  | 替换交付阶段模板。模板只是建议，不是门禁。 |

### `stage plan show`、`stage list` 和 `stage show`

| 选项                  | 说明                                             |
| --------------------- | ------------------------------------------------ |
| `-d, --delivery <id>` | Delivery ID（默认使用当前分支绑定的 Delivery）。 |

### `stage plan set`

| 选项                  | 说明                                             |
| --------------------- | ------------------------------------------------ |
| `-f, --file <path>`   | YAML 阶段计划文件。                              |
| `-d, --delivery <id>` | Delivery ID（默认使用当前分支绑定的 Delivery）。 |

## source

管理交付来源、链接和已捕获快照。

```text
umbraloom source [options] [command]
```

| 用法                           | 说明                                         |
| ------------------------------ | -------------------------------------------- |
| `add [options] <title>`        | 注册一个来源链接或引用。                     |
| `capture [options] <sourceId>` | 将文本快照捕获到来源中。                     |
| `list [options]`               | 列出来源。                                   |
| `import [options] <path>`      | 将本地文件或目录中的文本文件导入为来源。     |
| `watch [options] <path>`       | 轮询本地目录或文件，并在变化时捕获来源快照。 |
| `show [options] <sourceId>`    | 显示来源元数据和已捕获快照。                 |

### `source add <title>`

| 选项                       | 说明                                               | 默认值     |
| -------------------------- | -------------------------------------------------- | ---------- |
| `-l, --locator <value>`    | URL、文件路径或资源标识。                          |            |
| `-k, --kind <kind>`        | 来源类型（document、meeting、prototype 等）。      | `document` |
| `--provider <provider>`    | 来源提供方（manual、yuque、git、local 等）。       | `manual`   |
| `-a, --access-hint <text>` | 给宿主的来源获取提示。                             |            |
| `--description <text>`     | 来源描述。                                         |            |
| `-m, --metadata <json>`    | JSON 元数据对象。                                  |            |
| `-d, --delivery <id>`      | Delivery 范围（默认使用当前分支绑定的 Delivery）。 |            |
| `-p, --project <id>`       | 项目范围。                                         |            |
| `-c, --core`               | Core 级来源。                                      |            |
| `-i, --id <id>`            | 来源 ID。                                          |            |

### `source capture <sourceId>`

| 选项                    | 说明                           | 默认值          |
| ----------------------- | ------------------------------ | --------------- |
| `-f, --file <path>`     | 要捕获的文本或 Markdown 文件。 |                 |
| `-t, --title <title>`   | 快照标题。                     |                 |
| `--mime-type <type>`    | 快照 MIME 类型。               | `text/markdown` |
| `-m, --metadata <json>` | JSON 元数据对象。              |                 |

### `source list`

| 选项                    | 说明               |
| ----------------------- | ------------------ |
| `-d, --delivery <id>`   | Delivery ID。      |
| `-p, --project <id>`    | 项目 ID。          |
| `-c, --core`            | 仅 Core 级来源。   |
| `-k, --kind <kind>`     | 按来源类型过滤。   |
| `--provider <provider>` | 按来源提供方过滤。 |

### `source import <path>`

| 选项                    | 说明                                               | 默认值     |
| ----------------------- | -------------------------------------------------- | ---------- |
| `-d, --delivery <id>`   | Delivery 范围（默认使用当前分支绑定的 Delivery）。 |            |
| `-p, --project <id>`    | 项目范围。                                         |            |
| `-c, --core`            | Core 级来源。                                      |            |
| `-k, --kind <kind>`     | 来源类型。                                         | `document` |
| `--provider <provider>` | 来源提供方。                                       | `local`    |

### `source watch <path>`

| 选项                       | 说明                                               | 默认值     |
| -------------------------- | -------------------------------------------------- | ---------- |
| `-d, --delivery <id>`      | Delivery 范围（默认使用当前分支绑定的 Delivery）。 |            |
| `-p, --project <id>`       | 项目范围。                                         |            |
| `-c, --core`               | Core 级来源。                                      |            |
| `-k, --kind <kind>`        | 来源类型。                                         | `document` |
| `--provider <provider>`    | 来源提供方。                                       | `local`    |
| `-i, --interval <seconds>` | 轮询间隔（秒）。                                   | `2`        |

### `source show <sourceId>`

| 选项                     | 说明                     |
| ------------------------ | ------------------------ |
| `-v, --version <number>` | 要显示的 snapshot 版本。 |
| `-c, --content`          | 输出 snapshot 内容。     |

## task

查看并完成交付任务。

```text
umbraloom task [options] [command]
```

| 用法                | 说明                      |
| ------------------- | ------------------------- |
| `list [options]`    | 列出 Delivery 任务。      |
| `show <taskId>`     | 显示一个任务。            |
| `complete <taskId>` | 将 open 任务标记为 done。 |
| `cancel <taskId>`   | 取消一个 open 任务。      |

### `task list`

| 选项                    | 说明                                    |
| ----------------------- | --------------------------------------- |
| `-d, --delivery <id>`   | Delivery ID。                           |
| `-p, --project <id>`    | 项目 ID。                               |
| `-s, --status <status>` | 任务状态：`open`、`done`、`cancelled`。 |
| `--stage <id>`          | 阶段 ID。                               |
| `-k, --kind <kind>`     | 任务类型。                              |

## knowledge

管理持久需求知识。

```text
umbraloom knowledge [options] [command]
```

| 用法                      | 说明                           |
| ------------------------- | ------------------------------ |
| `add [options] <title>`   | 从内联文本或文件添加一条知识。 |
| `list [options]`          | 列出知识条目。                 |
| `show <knowledgeId>`      | 显示一条知识。                 |
| `confirm <knowledgeId>`   | 将知识标记为 confirmed。       |
| `supersede <knowledgeId>` | 将知识标记为 superseded。      |

### `knowledge add <title>`

| 选项                    | 说明                                                                  |
| ----------------------- | --------------------------------------------------------------------- |
| `-f, --file <path>`     | 从文本文件读取内容。                                                  |
| `--content <text>`      | 内联知识内容。                                                        |
| `-k, --kind <kind>`     | 知识类型（默认：`note`）。                                            |
| `-s, --status <status>` | 状态：`candidate`、`confirmed` 或 `superseded`（默认：`candidate`）。 |
| `-d, --delivery <id>`   | Delivery ID（默认使用当前分支绑定的 Delivery）。                      |
| `-c, --core`            | Core 级知识，而不是 Delivery 范围知识。                               |

### `knowledge list`

| 选项                    | 说明                  |
| ----------------------- | --------------------- |
| `-s, --status <status>` | 按状态过滤。          |
| `-d, --delivery <id>`   | 按 Delivery ID 过滤。 |
| `-k, --kind <kind>`     | 按类型过滤。          |

## recall

搜索归档 Delivery、Spec、来源和知识。

```text
umbraloom recall [options] <query>
```

| 选项                  | 说明                      | 默认值 |
| --------------------- | ------------------------- | ------ |
| `-a, --all`           | 包含活动中的 Delivery。   |        |
| `-c, --candidates`    | 包含 candidate 知识条目。 |        |
| `-l, --limit <count>` | 最大命中数量。            | `20`   |

## host

管理宿主集成。

```text
umbraloom host [options] [command]
```

| 用法               | 说明                                                      |
| ------------------ | --------------------------------------------------------- |
| `list`             | 列出可用的宿主适配器。                                    |
| `skills`           | 列出可注入宿主的内置 capability skill。                   |
| `install <hostId>` | 全局安装或刷新工作流命令或 skill，以及 capability skill。 |
| `init [hostId]`    | 为已全局安装的宿主完整复制项目级 host 内容。              |
| `status [hostId]`  | 显示全局宿主集成状态。                                    |
| `remove <hostId>`  | 全局移除一个宿主集成。                                    |

可用的宿主 ID 是 `claude-code`、`codex`、`qoder`、`deepseek-harness`、`cursor`、`copilot-cli`、`gemini-cli`、`windsurf`、`opencode`、`kiro`、`junie` 和 `factory-droid`。没有原生命令面的宿主会把工作流动作安装为 skill。参见 [已适配 Agent](supported-agents.zh-CN.md)。

宿主安装是全局的，不需要 Core 或项目。分支通过 `umbraloom delivery use` 绑定 Delivery；参见 [宿主适配与全局能力 skill](hosts-and-skills.zh-CN.md)。

`host init` 是项目级兼容模式：它要求宿主已全局安装，并在项目内完整复制工作流与 capability skill；没有项目指针时使用当前目录。项目级状态记录在 `.umbraloom/hosts/`。使用 `umbraloom host init --all` 处理所有已全局安装的宿主；如果宿主未全局安装，CLI 会退出并提示先运行 `umbraloom host install <hostId>`。

只有 `host init` 有命令专属选项：`--all`。

## status

显示当前 Core、项目、分支、绑定的 Delivery 和业务逻辑。

```text
umbraloom status [options]
```

## doctor

检查本地 Index、Core 和项目指针。

```text
umbraloom doctor [options]
```

## help

显示命令帮助。

```text
umbraloom help [command]
```
