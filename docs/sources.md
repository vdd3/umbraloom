# Sources

English | [简体中文](sources.zh-CN.md)

The source layer records links, metadata, optional access hints, and immutable text snapshots. It is deliberately provider-neutral: a team can keep its primary content in Yuque, a self-hosted Git repository, local directories, or another host tool, while the Core keeps the reference and the evidence used during delivery.

The Core does not store provider credentials and does not implement permissions. The host agent uses its own tools, MCP servers, CLI commands, and skills to access remote systems. The host then records the source reference and any captured snapshot in the Core.

## Source records

A source is a Core-level record with a scope:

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

- `provider` is free-form, for example `yuque`, `git`, `local`, `inbox`, `mcp`, `url`, or `manual`.
- `kind` is free-form, for example `document`, `meeting`, `prototype`, `requirement`, `system-analysis`, or `test-analysis`.
- `locator` is the URL, path, repository reference, or resource identifier.
- `accessHint` tells a host how it can retrieve the content, for example which MCP server or CLI to use.
- `scope` is `core`, a `delivery`, or a `project`.
- `metadata` stores provider-specific fields such as owners, dates, participants, or repository paths.

Sources are stored at `sources/<source-id>/source.yaml`.

## Snapshots

Each source has immutable snapshots at `sources/<source-id>/vNNNN.yaml`:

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

Snapshots are text-based. New content creates a new version with a content hash; earlier versions are preserved. A source can also exist before any snapshot has been captured. The source's `currentVersion` tracks the newest snapshot.

The snapshot is evidence, not the canonical remote document. When the remote document changes, capture a new snapshot or let a local watcher capture it. Core history is never overwritten.

## Commands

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

- `source add` registers a link or reference. Without `--project` or `--core`, it scopes the source to the branch-bound delivery.
- `source capture` stores a text snapshot from a file.
- `source list` shows the branch-bound delivery's sources by default, including its projects and Core-wide sources. `--delivery`, `--project`, and `--core` select a different scope.
- `source show` prints source metadata and snapshots. `--content` prints a snapshot; `--version` selects a snapshot.
- `source import` scans a file or directory once and creates or updates local sources. Supported text extensions are `.md`, `.markdown`, `.txt`, `.yaml`, `.yml`, `.json`, and `.csv`.
- `source watch` polls a file or directory and captures changed snapshots. An inbox is a local directory that can be watched the same way.

Local imports use the file path as the locator and are intended for local or team-shared content. Remote references remain preferable for content that lives in Yuque or Git.

Sources add `source.created` and `source.snapshot-created` events. Delivery- and project-scoped sources also add `source → scope` trace links.

## Host access

Hosts use the CLI for source metadata, snapshots, and writes:

```bash
umbraloom source list
umbraloom source show refund-brief --content
umbraloom source capture refund-brief -f refund-brief.md
```

When a host can read the local Core directory, it can inspect `sources/` directly as read-only data. Its own tools, MCP servers, CLI commands, and skills remain responsible for fetching remote content; the Core does not store provider credentials or implement permissions. Source records include `provider`, `locator`, and `accessHint` so the host can resolve the content in its own environment. See [Core Synchronization](core-sync.md) for the local replica and sync model for team Cores.

The host agent is responsible for resolving remote systems and producing content. The Core is responsible for references, hashes, scopes, versions, events, and trace links.

## Boundaries

Source support does not include:

- built-in Yuque, Feishu, DingTalk, Tencent Meeting, or Git authentication;
- provider-specific API clients or background remote synchronization;
- permission or member management;
- binary snapshots or attachment storage.

The `source-connector` module type remains available for future installable adapters. The current design intentionally leaves provider access to the host and deployment environment.
