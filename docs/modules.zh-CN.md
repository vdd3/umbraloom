# 模块、能力与版本固定

[English](modules.md) | 简体中文

P3 增加了本地模块系统：manifest 约定、本地模块仓库、能力清单和 Delivery 级版本固定。它不执行模块，也不加载 host adapter。semantic-skill 模块和宿主导出已在全局宿主迭代中移除；模块仍作为其他模块类型的扩展点保留。

使用 `npm install -g @umbraloom/cli` 安装 CLI；如果使用构建产物，可在下文中用 `node packages/cli/dist/index.js` 替代 `umbraloom`。

## 两个权威

模块数据有意拆分到共享 Core 和本地机器：

- **Core**：`deliveries/<delivery-id>/delivery.yaml` 记录 Delivery 固定的版本。固定信息属于 Delivery，可以通过团队 Core 共享。
- **本地机器**：`$UMBRALOOM_HOME/modules/` 保存已安装的模块包和本地启用状态。它不属于任何 Core，也不会自动共享。

收到包含固定模块版本 Delivery 的团队成员，需要在本地安装相同版本。之后模块目录可以自动化这一步；P3 只从本地目录安装。

## 本地模块仓库

```text
$UMBRALOOM_HOME/
  modules/
    state.yaml
    <module-id>/
      <version>/
        module.yaml
        ...module files
```

`state.yaml` 记录哪个已安装版本是 active，以及模块是否 enabled：

```yaml
schemaVersion: 1
modules:
  - id: order-skill
    enabled: true
    activeVersion: 0.1.0
```

已安装版本通过目录布局发现。模块目录根下必须包含 `module.yaml`。

### 生命周期

- `install` 将本地模块目录复制到 `modules/<module-id>/<version>/`。已安装版本不可变；重复安装相同版本会报错。
- 第一个安装的版本成为 active、enabled 版本。安装另一个版本不会改变 active 版本。
- `enable` 重新启用 active 版本。带版本参数时会切换 active 版本并启用它；在任何状态存在之前，它会选择最新的已安装版本。
- `disable` 保留已安装版本，但将模块从能力清单中移除。
- `remove` 移除一个已安装版本。其他版本仍存在时不能移除 active 版本；需要先切换 active 版本。省略版本会移除整个模块。
- `list` 和 `show` 即使模块被禁用也会包含已安装版本。

模块仓库是机器本地状态。丢失它不会改变 Core 中的固定版本；重新安装固定版本即可恢复本地可用性。

## 模块 manifest

每个模块都有一个 `module.yaml`：

```yaml
schemaVersion: 1
id: yuque-connector
name: Yuque connector
version: 0.1.0
type: source-connector
description: Read Yuque documents as sources for Umbraloom.
capabilities:
  - id: source.yuque
    description: Read Yuque documents.
```

字段：

- `schemaVersion` 必须是 `1`。
- `id` 是小写 slug，标识模块。
- `name` 是显示名称。
- `version` 是语义版本：`major.minor.patch`，可带预发布和构建元数据。
- `type` 是 `host-adapter`、`source-connector`、`gate`、`report`、`storage` 或 `other`。
- `description` 可选。
- `capabilities` 至少包含一个能力。能力 ID 是小写点分隔段，例如 `skill.requirements`、`source.yuque` 或 `host.claude-code`。同一模块内能力 ID 必须唯一。

## 能力清单

`umbraloom module capabilities` 列出 **enabled 模块在其 active 版本上**提供的能力：

```text
source.yuque  yuque-connector@0.1.0  [source-connector]  Read Yuque documents.
```

引擎通过 `ModuleStore.capabilities()` 暴露同一份清单。被禁用的模块不会包含在内。两个模块可以声明相同的能力 ID；P3 分别报告每个提供者，不解决提供者冲突。

## Delivery 版本固定

Delivery 的 `moduleVersions` 映射记录精确版本：

```yaml
schemaVersion: 1
id: order-refunds
name: Order refunds
projectIds:
  - backend
moduleVersions:
  order-skill: 0.1.0
```

固定命令在写入前校验版本已在本地安装：

```bash
umbraloom module pin order-skill 0.1.0
umbraloom module pin order-skill 0.2.0 --delivery order-refunds
umbraloom module unpin order-skill
umbraloom delivery show order-refunds
```

未提供 `--delivery` 时，pin 和 unpin 使用当前分支绑定的 Delivery。重新固定模块会替换其版本。固定不会改变本地启用状态或 active 版本。每次变更都会在 Core 中产生 `delivery.module-pinned` 或 `delivery.module-unpinned` 事件。

引擎还暴露 `ModuleStore.resolve(moduleVersions)`，为固定的版本映射返回已安装 manifest；如果固定版本未安装则会失败。启用状态和 active 版本选择仍是本地模块仓库设置。

P3 记录固定版本并校验已安装版本，但它不运行模块。宿主集成不再从固定模块导出 semantic skill。

## 命令

```bash
umbraloom module install ./path/to/module
umbraloom module list
umbraloom module show order-skill
umbraloom module show order-skill 0.1.0
umbraloom module enable order-skill
umbraloom module enable order-skill 0.2.0
umbraloom module disable order-skill
umbraloom module remove order-skill 0.1.0
umbraloom module remove order-skill
umbraloom module capabilities
umbraloom module pin order-skill 0.1.0
umbraloom module unpin order-skill
umbraloom delivery show order-refunds
```

只检查或修改本地仓库的 `module` 命令不需要 Core。`pin` 和 `unpin` 会解析当前 Core 和 Delivery 上下文。

## 边界

P3 有意不包含：

- 模块执行、沙箱化，或加载可安装的 host-adapter 模块（P4 在 `@umbraloom/hosts` 中提供第一方宿主适配器）；
- 模块依赖、冲突解析或能力协商；
- 远程目录、下载、签名或来源校验；
- 按 Core 安装或同步模块；
- 模块配置、密钥或运行时权限。

这些事项属于宿主、阶段、连接器和目录阶段。模块 manifest 使用 `schemaVersion`，使约定可以显式演进。
