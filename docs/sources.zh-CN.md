# 来源

[English](sources.md) | 简体中文

来源层记录链接、元数据、可选访问提示和不可变文本快照。它刻意保持提供方中立：团队可以把主要内容放在语雀、自托管 Git 仓库、本地目录或其他宿主工具中，而 Core 保存引用以及交付过程中使用的证据。

Core 不保存提供方凭据，也不实现权限。宿主 Agent 使用自己的工具、MCP server、CLI 命令和 skill 访问远程系统，然后把来源引用和捕获的快照记录到 Core。

## 来源记录

来源是带作用域的 Core 级记录：

```yaml
schemaVersion: 1
id: refund-brief
title: Refund brief
description: Product document for the refund requirement.
kind: document
provider: yuque
locator: https://yuque.example/teams/product/docs/refund-brief
accessHint: Read with the Yuque MCP server.
scope:
  type: delivery
  deliveryId: order-refunds
metadata:
  owner: product
currentVersion: 2
createdAt: '2026-03-01T10:00:00.000Z'
updatedAt: '2026-03-01T10:05:00.000Z'
```

- `provider` 是自由字符串，例如 `yuque`、`git`、`local`、`inbox`、`mcp`、`url` 或 `manual`。
- `kind` 是自由字符串，例如 `document`、`meeting`、`prototype`、`requirement`、`system-analysis` 或 `test-analysis`。
- `locator` 是 URL、路径、仓库引用或资源标识符。
- `accessHint` 告诉宿主如何获取内容，例如使用哪个 MCP server 或 CLI。
- `scope` 是 `core`、`delivery` 或 `project`。
- `metadata` 保存提供方相关字段，例如 owner、日期、参与者或仓库路径。

来源保存在 `sources/<source-id>/source.yaml`。

## 快照

每个来源都有位于 `sources/<source-id>/vNNNN.yaml` 的不可变快照：

```yaml
schemaVersion: 1
sourceId: refund-brief
version: 1
title: Refund brief
content: Customers can request a refund within 30 days.
contentHash: <sha256>
mimeType: text/markdown
capturedAt: '2026-03-01T10:05:00.000Z'
metadata: {}
```

快照基于文本。新内容会创建带内容哈希的新版本；旧版本会保留。来源也可以在尚未捕获任何快照时存在。来源的 `currentVersion` 跟踪最新快照。

快照是证据，不是远程文档的权威副本。远程文档变化时，捕获新快照，或让本地 watcher 捕获。Core 历史永远不会被覆盖。

## 命令

```bash
umbraloom source add "Refund brief" \
  --locator https://yuque.example/docs/refund-brief \
  --kind document --provider yuque \
  --access-hint "Read with the Yuque MCP server."

umbraloom source capture refund-brief --file refund-brief.md
umbraloom source list
umbraloom source list --project backend
umbraloom source list --core
umbraloom source show refund-brief --content
umbraloom source show refund-brief --version 1 --content

umbraloom source import ./docs --kind document --provider local
umbraloom source watch ./docs --interval 2
```

- `source add` 注册链接或引用。未提供 `--project` 或 `--core` 时，来源作用域为当前分支绑定的 Delivery。
- `source capture` 从文件保存文本快照。
- `source list` 默认显示当前分支绑定 Delivery 的来源，包括其项目和 Core 级来源。`--delivery`、`--project` 和 `--core` 选择其他作用域。
- `source show` 打印来源元数据和快照。`--content` 打印快照内容；`--version` 选择快照。
- `source import` 扫描一次文件或目录，创建或更新本地来源。支持的文本扩展名是 `.md`、`.markdown`、`.txt`、`.yaml`、`.yml`、`.json` 和 `.csv`。
- `source watch` 轮询文件或目录并捕获变化的快照。inbox 是一个本地目录，也可以用同样方式监听。

本地导入使用文件路径作为 locator，适用于本地或团队共享内容。对于位于语雀或 Git 中的内容，仍然优先使用远程引用。

来源会添加 `source.created` 和 `source.snapshot-created` 事件。Delivery 和项目范围的来源还会添加 `source → scope` 追溯链接。

## 宿主访问

宿主通过 CLI 处理来源元数据、快照和写入：

```bash
umbraloom source list
umbraloom source show refund-brief --content
umbraloom source capture refund-brief -f refund-brief.md
```

宿主能够读取本地 Core 目录时，可以直接把 `sources/` 作为只读数据检查。远程内容仍由宿主自己的工具、MCP server、CLI 命令和 skill 获取；Core 不保存提供方凭据，也不实现权限。来源记录包含 `provider`、`locator` 和 `accessHint`，让宿主能在自己的环境中解析内容。团队 Core 的本地 replica 和同步模型见 [Core 同步](core-sync.zh-CN.md)。

宿主 Agent 负责解析远程系统并生成内容。Core 负责引用、哈希、作用域、版本、事件和追溯链接。

## 边界

来源支持不包含：

- 内置的语雀、飞书、钉钉、腾讯会议或 Git 认证；
- 提供方专用 API 客户端或后台远程同步；
- 权限或成员管理；
- 二进制快照或附件存储。

`source-connector` 模块类型仍保留给未来的可安装适配器。当前设计有意把提供方访问交给宿主和部署环境。
