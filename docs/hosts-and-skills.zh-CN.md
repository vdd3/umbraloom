# 宿主适配与全局能力 skill

[English](hosts-and-skills.md) | 简体中文

宿主适配器将已支持的 Agent 连接到 Umbraloom。它们会在用户级生成宿主原生命令或 skill 以及 capability skill，并可为项目级 Agent 额外生成完整的项目级副本。引擎和 CLI 保持确定性、不调用模型；宿主 Agent 负责语义工作。

使用 `npm install -g @umbraloom/cli` 安装 CLI；如果使用构建产物，可在下文中用 `node packages/cli/dist/index.js` 替代 `umbraloom`。生成的宿主命令会调用 `umbraloom` 可执行文件，因此在使用前请先将 CLI 放入 `PATH`。

## 宿主集成模型

宿主适配器位于 `@umbraloom/hosts`。引擎不依赖任何已支持的 Agent；CLI 将宿主服务与用户级宿主目录组合，在需要项目级副本时也会使用项目目录。

全局安装是默认且权威的一层：

- 生成的命令文件和 capability skill 位于用户级宿主目录。
- `$UMBRALOOM_HOME/hosts/<host-id>.yaml` 记录该宿主集成管理的目录。
- 全局集成的安装、刷新和移除只管理状态文件中记录的路径；不会覆盖不属于自己的现有目录。
- `host install` 不需要 Core 或已附加项目，可在任意目录运行。

项目级副本由 `host init` 生成：

- 要求同一宿主已先全局安装；缺少全局安装时会给出安装指引，而不是静默复制。
- 将完整的工作流与 capability skill 集合复制到项目级宿主目录。
- `<project>/.umbraloom/hosts/<host-id>.yaml` 记录项目级托管路径。
- 使用相同的冲突规则：不会覆盖未托管的路径。
- `host init <host-id>` 在项目内以已附加项目的根目录为目标，否则使用当前目录；`host init --all` 处理所有已全局安装的宿主。

完整的内置适配器列表、用户级目录和调用示例见 [已适配 Agent](supported-agents.zh-CN.md)。Claude Code 和 Qoder 安装用户级原生命令与 capability skill；Codex、DeepSeek Harness 以及直接使用的 Agent 将工作流动作和 capability skill 安装为 `SKILL.md` 文件夹。DeepSeek Harness 的命令 skill 设置 `disable-model-invocation: true` 和 `user-invocable: true`；其他基于 skill 的宿主使用标准的 `name` 与 `description` frontmatter。

## 命令

内置宿主会安装以下命令面。`umbraloom-guide` 是直接使用的 Agent 的入口，`setup` 处理尚未附加的工作区，`umbraloom-preflight` 负责上下文检查。

| 命令      | 用途                                                                |
| --------- | ------------------------------------------------------------------- |
| `setup`   | 创建或加入 Core、附加当前项目、初始化业务逻辑并选择 Delivery        |
| `status`  | 查看 Core、项目、分支、绑定的 Delivery、业务逻辑、Spec 和未完成工作 |
| `recall`  | 搜索归档需求记忆、Spec、来源和知识条目                              |
| `stage`   | 查看阶段模板和推荐的 Spec 类型                                      |
| `propose` | 为当前分支绑定的 Delivery 起草变更提案                              |
| `apply`   | 接受提案、标记为 applied 并开始实现                                 |
| `revise`  | 根据用户反馈修订活动 Change 的规格目标或任务计划                    |
| `verify`  | 验证 applied Change 并将其目标合并进当前 Spec                       |
| `archive` | 更新业务逻辑并归档一个已完成的 Delivery                             |

所有宿主使用相同命令，只是调用形式不同：

- Claude Code：`/umbraloom:setup`、`/umbraloom:status`、`/umbraloom:propose` 等。
- Codex：`$umbraloom-setup`、`$umbraloom-status`、`$umbraloom-propose` 等。
- Qoder：`/umbraloom:setup`、`/umbraloom:status`、`/umbraloom:propose` 等。
- DeepSeek Harness：`/umbraloom-setup`、`/umbraloom-status`、`/umbraloom-propose` 等。
- 只有 skill 面的宿主：当宿主支持 skill 调用时，可调用 `umbraloom-guide`、`umbraloom-preflight` 和 `umbraloom-<command>` skill；否则直接要求 Agent 使用 Umbraloom。参见 [已适配 Agent](supported-agents.zh-CN.md)。

生成的提示词遵循 Core 驱动的工作流：

- `setup` 可以在 Core 尚不存在时运行，用于创建或加入 Core、附加当前项目，并写入第一份业务逻辑基线。
- 在执行任何 Umbraloom 操作前，使用 `umbraloom-preflight` skill、运行 `umbraloom status` 并检查当前分支绑定的 Delivery。如果当前分支没有绑定 Delivery，询问用户要使用哪个 Delivery，然后运行 `umbraloom delivery use <delivery-id>`。
- `propose`、`apply`、`revise` 和 `verify` 使用当前分支绑定的 Delivery。过期 Spec、计划覆盖率、任务完成情况和证据都是建议信息，不会阻塞验证或归档。
- `archive` 会读取当前业务逻辑，根据最终 Spec、代码、测试和证据应用 Delivery 范围的业务逻辑 delta，然后归档 Delivery。参见 [业务逻辑](business-logic.zh-CN.md)。
- 宿主提示词不会直接编辑 Core 文件；它们使用自己的工具、MCP server、CLI 命令和 skill 读取远程来源、检查文件、编辑代码并运行测试。

## Capability skill

全局 `host install` 会安装内置 capability skill。它们是不依赖具体命令的指令，宿主 Agent 可以在相关时加载；工作流命令仍然是显式由用户发起的动作。

| Skill                   | 用途                                                                      |
| ----------------------- | ------------------------------------------------------------------------- |
| `umbraloom-guide`       | 直接使用的 Agent 的入口：上下文、setup、分支绑定、业务逻辑、Change 和归档 |
| `umbraloom-preflight`   | 在任何 Umbraloom 操作前检查 Core、项目、分支、绑定的 Delivery 和业务逻辑  |
| `umbraloom-core-access` | 通过 `umbraloom core path` 定位本地 Core、读取其布局，并遵循只读规则      |
| `umbraloom-memory`      | 召回、知识维护、来源/快照访问和验证证据                                   |
| `umbraloom-delivery`    | 阶段模板指引、业务逻辑更新、Spec 影响、活动 Change 计划和归档             |
| `umbraloom-sync`        | 刷新或推送本地 Core replica，并解决同步冲突工作区                         |

这些 skill 的源文件位于仓库根目录的 `skills/<skill-name>/SKILL.md`；参见 [内置能力 skill](../skills/README.zh-CN.md)。`@umbraloom/hosts` 构建时会将该目录复制到 `dist/skills`；`host install` 会把每个 skill 注入用户级 skill 目录，`host init` 会把完整 skill 和工作流集合复制到项目级目录。

`umbraloom host skills` 列出内置 capability skill，不需要附加项目。要添加或修改内置 skill，只需要添加或编辑对应文件夹和 `SKILL.md`；不需要修改 TypeScript 注册表或代码。文件夹名必须与 frontmatter 的 `name` 一致。

`umbraloom host status` 列出全局已安装的 capability skill。兼容宿主可以根据描述选择它们；用户也可以显式调用命令。

## 用法

```bash
# 每台机器、每个宿主安装一次；不需要 Core 或项目
umbraloom host install claude-code
umbraloom host install codex
umbraloom host install qoder
umbraloom host install deepseek-harness
umbraloom host install cursor
umbraloom host install copilot-cli
umbraloom host install gemini-cli
umbraloom host install windsurf
umbraloom host install opencode
umbraloom host install kiro
umbraloom host install junie
umbraloom host install factory-droid

umbraloom host status
umbraloom host list
umbraloom host skills
```

全局安装是宿主的权威集成。`host init` 为项目级 Agent 增加完整的项目级镜像；项目级副本与全局状态分离。semantic-skill 的宿主导出不属于这两层。

分支选择按 Core、项目和分支保存。一条分支最多绑定一个 Delivery，一个 Delivery 可以绑定多条分支。需要在每条分支上显式运行 `umbraloom delivery use <delivery-id>`。`delivery create` 不会自动绑定。

```bash
# 在项目内，全局安装之后
umbraloom host init claude-code
umbraloom host init --all

# 初始化 Core 时的一步便捷方式
umbraloom init -p --host claude-code
```

`umbraloom status` 输出当前分支和绑定的 Delivery。`host status` 输出托管的全局命令面与 capability skill。

## 边界

当前宿主集成不包含：

- IDE 扩展宿主或远程云端 Agent；
- semantic-skill 模块或宿主 skill 导出；
- 从模块仓库加载可安装的 host adapter 模块；
- 远程模块目录；
- 内置的提供商认证、权限或平台专用连接器；
- 自动知识提取或向量召回。

业务逻辑提取是宿主 Agent 的语义任务。引擎校验、版本化、应用并保存产生的业务 delta；参见 [业务逻辑](business-logic.zh-CN.md)。
