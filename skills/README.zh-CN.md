# Umbraloom Skills

[English](README.md) | 简体中文

内置 capability skill 保存在这里，形式为普通的 skill 文件夹。每个文件夹包含一个带有 YAML frontmatter 和指令正文的 `SKILL.md`。`umbraloom host install` 会将这些 skill 注入用户级宿主目录；对于项目级作用域的 Agent，`umbraloom host init` 会将它们复制到项目级宿主目录。

| Skill                   | 用途                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------- |
| `umbraloom-guide`       | 直接使用的 Agent 的入口：setup、分支、业务逻辑、Change 与归档流程。                            |
| `umbraloom-preflight`   | 在执行任何 Umbraloom 操作前检查当前 Core、项目、Git 分支、分支绑定的 Delivery 和最新业务逻辑。 |
| `umbraloom-core-access` | 定位并读取本地 Core、理解目录布局，并组合只读文件访问与 CLI 查询。                             |
| `umbraloom-memory`      | 召回历史需求、维护知识、检查来源与快照，并查看证据。                                           |
| `umbraloom-delivery`    | 迭代 Spec、Change、阶段模板、依据关系、影响分析、验证和交付归档。                              |
| `umbraloom-sync`        | 刷新或推送本地 Core replica，并在本地冲突工作区中合并同步冲突。                                |

## 添加内置 skill

创建 `skills/<skill-name>/SKILL.md`，写入包含 `name` 和 `description` 的 frontmatter，以及非空的指令正文。文件夹名必须与 frontmatter 中的 `name` 一致。不需要注册表或 TypeScript 定义；宿主集成会直接读取文件夹内容。

宿主包会将该目录复制到构建产物中，`host install` 会把每个 `SKILL.md` 写入宿主的 skill 目录。当前内置 skill 都是单文件 `SKILL.md` 文件夹；额外参考文件不属于当前的宿主注入约定。

## 生命周期

- `umbraloom host install <host-id>` 将内置 skill 注入用户级宿主目录。
- `umbraloom host init <host-id>` 或 `umbraloom host init --all` 会为已全局安装的宿主将完整 skill 和工作流集合复制到项目级宿主目录。
- `umbraloom host status` 列出全局已安装的 capability skill。
- `umbraloom host remove <host-id>` 移除该宿主集成管理的全局生成 skill 文件。
- 升级 CLI 后，重新运行一次 `umbraloom host install <host-id>` 刷新用户级生成文件。

这些 skill 是内置 capability skill，不通过模块仓库进行版本管理。

来源目录与打包决策见 [ADR 0016](../docs/adr/0016-skill-source-directory.md)。
