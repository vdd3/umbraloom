# Command Reference

English | [简体中文](commands.zh-CN.md)

This is the complete reference for the Umbraloom CLI. The command surface is the same on macOS, Linux, and Windows; see the [README](../README.en.md#quick-start) for platform-specific quick starts.

- `<value>` is required and `[value]` is optional.
- Every command supports `-h, --help`; the option tables below omit it.
- Options that accept a delivery default to the delivery bound to the current Git branch when omitted.
- Run `umbraloom <command> --help` for the exact runtime help.

## Synopsis

```text
umbraloom [options] [command]
```

Global options:

- `-V, --version` — Print the version number.
- `-h, --help` — Display help for a command.

## Command overview

| Command     | Purpose                                                               |
| ----------- | --------------------------------------------------------------------- |
| `init`      | Initialize a Core.                                                    |
| `core`      | Manage Cores.                                                         |
| `project`   | Manage projects.                                                      |
| `module`    | Manage local capability modules.                                      |
| `business`  | Manage Core-level business logic.                                     |
| `delivery`  | Manage deliveries.                                                    |
| `change`    | Manage change proposals and implementation plans.                     |
| `spec`      | Query current specifications.                                         |
| `stage`     | Inspect and customize the delivery stage template.                    |
| `source`    | Manage delivery sources, links, and captured snapshots.               |
| `task`      | Inspect and complete delivery tasks.                                  |
| `knowledge` | Manage durable requirement knowledge.                                 |
| `recall`    | Search archived deliveries, specs, sources, and knowledge.            |
| `host`      | Manage global host integrations.                                      |
| `status`    | Show the current Core, project, branch, delivery, and business logic. |
| `doctor`    | Check the local index, Cores, and project pointer.                    |
| `help`      | Display help for a command.                                           |

## init

Initialize a Core.

```text
umbraloom init [options]
```

| Option                  | Description                                                            |
| ----------------------- | ---------------------------------------------------------------------- |
| `-m, --mode <mode>`     | Core mode: `personal` or `team` (default: `personal`).                 |
| `-p, --personal`        | Initialize a personal Core.                                            |
| `-t, --team`            | Initialize a team Core.                                                |
| `-n, --name <name>`     | Core name.                                                             |
| `-i, --id <id>`         | Core ID.                                                               |
| `-l, --location <path>` | Core directory.                                                        |
| `--host <hostId>`       | Also install project-level host content for a globally installed host. |

## core

Manage Cores.

```text
umbraloom core [options] [command]
```

| Usage                      | Description                                                |
| -------------------------- | ---------------------------------------------------------- |
| `join <location>`          | Register an existing Core from a shared location.          |
| `clone [options] <remote>` | Create a local replica of a remote Core.                   |
| `sync [options]`           | Synchronize the current local Core with its remote origin. |
| `path`                     | Print the local path of the current project's Core.        |
| `use <core>`               | Set the default Core by ID or name.                        |
| `list`                     | List registered Cores.                                     |

### `core clone <remote>`

| Option                        | Description                          |
| ----------------------------- | ------------------------------------ |
| `-t, --transport <transport>` | Transport to use: `folder` or `git`. |
| `-p, --path <path>`           | Local replica directory.             |

### `core sync`

| Option           | Description                                                 |
| ---------------- | ----------------------------------------------------------- |
| `-s, --status`   | Show the sync origin and any pending conflict workspace.    |
| `-c, --continue` | Apply resolved sync conflict files.                         |
| `-a, --abort`    | Discard the pending sync conflict workspace.                |
| `--pull`         | Refresh from the remote Core without pushing local changes. |
| `--push`         | Push local changes without refreshing from the remote Core. |

The other `core` subcommands take no command-specific options.

## project

Manage projects.

```text
umbraloom project [options] [command]
```

| Usage                  | Description                                                   |
| ---------------------- | ------------------------------------------------------------- |
| `add [options] [path]` | Attach a project to a Core.                                   |
| `remove [path]`        | Detach this project pointer; the Core project record is kept. |
| `list [options]`       | List projects in a Core.                                      |

### `project add [path]`

| Option              | Description      |
| ------------------- | ---------------- |
| `-c, --core <core>` | Core ID or name. |
| `-n, --name <name>` | Project name.    |
| `-i, --id <id>`     | Project ID.      |

### `project list`

| Option              | Description      |
| ------------------- | ---------------- |
| `-c, --core <core>` | Core ID or name. |

## module

Manage local capability modules.

```text
umbraloom module [options] [command]
```

| Usage                                | Description                                                                |
| ------------------------------------ | -------------------------------------------------------------------------- |
| `install <path>`                     | Install a module from a local directory into the module store.             |
| `list`                               | List installed modules, versions, and enabled state.                       |
| `show <moduleId> [version]`          | Show a module manifest, installed versions, and capabilities.              |
| `enable <moduleId> [version]`        | Enable a module or switch its active installed version.                    |
| `disable <moduleId>`                 | Disable a module while keeping its installed versions.                     |
| `remove <moduleId> [version]`        | Remove one installed version, or the whole module when version is omitted. |
| `capabilities`                       | List capabilities provided by enabled modules at their active versions.    |
| `pin [options] <moduleId> <version>` | Pin an installed module version on a delivery.                             |
| `unpin [options] <moduleId>`         | Remove a module pin from a delivery.                                       |

### `module pin` and `module unpin`

| Option                | Description                                          |
| --------------------- | ---------------------------------------------------- |
| `-d, --delivery <id>` | Delivery ID (defaults to the branch-bound delivery). |

The other `module` subcommands take no command-specific options.

## business

Manage Core-level Business Logic. See [Business Logic](business-logic.md) for the delta format and workflows.

```text
umbraloom business [options] [command]
```

| Usage             | Description                                       |
| ----------------- | ------------------------------------------------- |
| `show [options]`  | Show the current overall business logic.          |
| `apply [options]` | Apply a business logic delta to the current Core. |

### `business show`

| Option               | Description                                                   |
| -------------------- | ------------------------------------------------------------- |
| `-a, --all`          | Show all rules instead of the current project view.           |
| `-p, --project <id>` | Filter rules by project ID (defaults to the current project). |

### `business apply`

| Option              | Description               |
| ------------------- | ------------------------- |
| `-f, --file <path>` | YAML business delta file. |

## delivery

Manage deliveries.

```text
umbraloom delivery [options] [command]
```

| Usage                                  | Description                                                        |
| -------------------------------------- | ------------------------------------------------------------------ |
| `create [options] <name>`              | Create a delivery for one or more projects without binding it.     |
| `list [options]`                       | List deliveries in the current Core and project context.           |
| `show <deliveryId>`                    | Show delivery details and pinned module versions.                  |
| `use <deliveryId>`                     | Bind the delivery to the current Core, project, and Git branch.    |
| `add-project <deliveryId> <projectId>` | Add a project to an active delivery and generate onboarding tasks. |
| `archive [options] <deliveryId>`       | Archive a completed delivery and clear local selections for it.    |

### `delivery create <name>`

| Option                 | Description                  |
| ---------------------- | ---------------------------- |
| `-p, --projects <ids>` | Comma-separated project IDs. |
| `-i, --id <id>`        | Delivery ID.                 |

### `delivery list`

| Option               | Description                  |
| -------------------- | ---------------------------- |
| `-a, --all`          | Include archived deliveries. |
| `-p, --project <id>` | Filter by project ID.        |

### `delivery archive <deliveryId>`

| Option              | Description               |
| ------------------- | ------------------------- |
| `-n, --note <text>` | Optional completion note. |

The other `delivery` subcommands take no command-specific options.

## change

Manage change proposals and implementation plans.

```text
umbraloom change [options] [command]
```

| Usage                           | Description                                                            |
| ------------------------------- | ---------------------------------------------------------------------- |
| `create [options]`              | Create a proposed change from a YAML change file.                      |
| `list [options]`                | List changes.                                                          |
| `show <changeId>`               | Show a change, its specification targets, and its task plan.           |
| `apply <changeId>`              | Mark a proposed change as applied and ready for implementation.        |
| `revise [options] <changeId>`   | Revise the title, targets, or task plan of a non-merged change.        |
| `evidence [options] <changeId>` | Record optional verification evidence for a change.                    |
| `verify <changeId>`             | Verify an applied change and merge its targets into the current specs. |

### `change create`

| Option                | Description                                          |
| --------------------- | ---------------------------------------------------- |
| `-f, --file <path>`   | YAML change file.                                    |
| `-d, --delivery <id>` | Delivery ID (defaults to the branch-bound delivery). |
| `-i, --id <id>`       | Change ID.                                           |

### `change list`

| Option                | Description                                          |
| --------------------- | ---------------------------------------------------- |
| `-d, --delivery <id>` | Delivery ID (defaults to the branch-bound delivery). |

### `change revise <changeId>`

| Option              | Description         |
| ------------------- | ------------------- |
| `-f, --file <path>` | YAML revision file. |

### `change evidence <changeId>`

| Option                    | Description                      |
| ------------------------- | -------------------------------- |
| `-s, --summary <text>`    | Verification result summary.     |
| `-k, --kind <kind>`       | Evidence kind (default: `test`). |
| `-c, --command <command>` | Verification command.            |
| `-u, --url <url>`         | Result or CI link.               |

The other `change` subcommands take no command-specific options.

## spec

Query current specifications.

```text
umbraloom spec [options] [command]
```

| Usage                     | Description                                                                  |
| ------------------------- | ---------------------------------------------------------------------------- |
| `list [options]`          | List current specifications in the current Core.                             |
| `show [options] <specId>` | Show a specification and a selected version.                                 |
| `stale [options]`         | List specifications whose basis has changed since their version was created. |
| `impact <specId>`         | List current specifications that depend on a specification.                  |

### `spec list` and `spec stale`

| Option                | Description                    |
| --------------------- | ------------------------------ |
| `-k, --kind <kind>`   | Filter by spec kind.           |
| `-p, --project <id>`  | Filter by project scope.       |
| `-d, --delivery <id>` | Filter by delivery membership. |

### `spec show <specId>`

| Option                    | Description          |
| ------------------------- | -------------------- |
| `-v, --version <version>` | Spec version number. |

## stage

Inspect and customize the delivery stage template. Stage templates are guidance, not gates.

```text
umbraloom stage [options] [command]
```

| Usage                      | Description                                                                  |
| -------------------------- | ---------------------------------------------------------------------------- |
| `plan`                     | Inspect or replace the delivery stage template.                              |
| `list [options]`           | List the delivery stage template and matching specifications.                |
| `show [options] [stageId]` | Show one stage template entry, or the whole template when no stage is given. |

### `stage plan`

```text
umbraloom stage plan [options] [command]
```

| Usage                         | Description                                                                |
| ----------------------------- | -------------------------------------------------------------------------- |
| `show [options] [deliveryId]` | Show the stages in the current stage template.                             |
| `set [options] [deliveryId]`  | Replace the delivery stage template. The template is guidance, not a gate. |

### `stage plan show`, `stage list`, and `stage show`

| Option                | Description                                          |
| --------------------- | ---------------------------------------------------- |
| `-d, --delivery <id>` | Delivery ID (defaults to the branch-bound delivery). |

### `stage plan set`

| Option                | Description                                          |
| --------------------- | ---------------------------------------------------- |
| `-f, --file <path>`   | YAML stage plan file.                                |
| `-d, --delivery <id>` | Delivery ID (defaults to the branch-bound delivery). |

## source

Manage delivery sources, links, and captured snapshots.

```text
umbraloom source [options] [command]
```

| Usage                          | Description                                                          |
| ------------------------------ | -------------------------------------------------------------------- |
| `add [options] <title>`        | Register a source link or reference.                                 |
| `capture [options] <sourceId>` | Capture a text snapshot into a source.                               |
| `list [options]`               | List sources.                                                        |
| `import [options] <path>`      | Import text files from a local file or directory as sources.         |
| `watch [options] <path>`       | Poll a local directory or file and capture changed source snapshots. |
| `show [options] <sourceId>`    | Show source metadata and captured snapshots.                         |

### `source add <title>`

| Option                     | Description                                             | Default    |
| -------------------------- | ------------------------------------------------------- | ---------- |
| `-l, --locator <value>`    | URL, file path, or resource identifier.                 |            |
| `-k, --kind <kind>`        | Source kind (document, meeting, prototype, ...).        | `document` |
| `--provider <provider>`    | Source provider (manual, yuque, git, local, ...).       | `manual`   |
| `-a, --access-hint <text>` | Hint for hosts about how to fetch this source.          |            |
| `--description <text>`     | Source description.                                     |            |
| `-m, --metadata <json>`    | JSON metadata object.                                   |            |
| `-d, --delivery <id>`      | Delivery scope (defaults to the branch-bound delivery). |            |
| `-p, --project <id>`       | Project scope.                                          |            |
| `-c, --core`               | Core-wide source.                                       |            |
| `-i, --id <id>`            | Source ID.                                              |            |

### `source capture <sourceId>`

| Option                  | Description                       | Default         |
| ----------------------- | --------------------------------- | --------------- |
| `-f, --file <path>`     | Text or Markdown file to capture. |                 |
| `-t, --title <title>`   | Snapshot title.                   |                 |
| `--mime-type <type>`    | Snapshot MIME type.               | `text/markdown` |
| `-m, --metadata <json>` | JSON metadata object.             |                 |

### `source list`

| Option                  | Description                |
| ----------------------- | -------------------------- |
| `-d, --delivery <id>`   | Delivery ID.               |
| `-p, --project <id>`    | Project ID.                |
| `-c, --core`            | Core-wide sources only.    |
| `-k, --kind <kind>`     | Filter by source kind.     |
| `--provider <provider>` | Filter by source provider. |

### `source import <path>`

| Option                  | Description                                             | Default    |
| ----------------------- | ------------------------------------------------------- | ---------- |
| `-d, --delivery <id>`   | Delivery scope (defaults to the branch-bound delivery). |            |
| `-p, --project <id>`    | Project scope.                                          |            |
| `-c, --core`            | Core-wide sources.                                      |            |
| `-k, --kind <kind>`     | Source kind.                                            | `document` |
| `--provider <provider>` | Source provider.                                        | `local`    |

### `source watch <path>`

| Option                     | Description                                             | Default    |
| -------------------------- | ------------------------------------------------------- | ---------- |
| `-d, --delivery <id>`      | Delivery scope (defaults to the branch-bound delivery). |            |
| `-p, --project <id>`       | Project scope.                                          |            |
| `-c, --core`               | Core-wide sources.                                      |            |
| `-k, --kind <kind>`        | Source kind.                                            | `document` |
| `--provider <provider>`    | Source provider.                                        | `local`    |
| `-i, --interval <seconds>` | Polling interval in seconds.                            | `2`        |

### `source show <sourceId>`

| Option                   | Description                  |
| ------------------------ | ---------------------------- |
| `-v, --version <number>` | Snapshot version to display. |
| `-c, --content`          | Print the snapshot content.  |

## task

Inspect and complete delivery tasks.

```text
umbraloom task [options] [command]
```

| Usage               | Description                |
| ------------------- | -------------------------- |
| `list [options]`    | List delivery tasks.       |
| `show <taskId>`     | Show a task.               |
| `complete <taskId>` | Mark an open task as done. |
| `cancel <taskId>`   | Cancel an open task.       |

### `task list`

| Option                  | Description                               |
| ----------------------- | ----------------------------------------- |
| `-d, --delivery <id>`   | Delivery ID.                              |
| `-p, --project <id>`    | Project ID.                               |
| `-s, --status <status>` | Task status: `open`, `done`, `cancelled`. |
| `--stage <id>`          | Stage ID.                                 |
| `-k, --kind <kind>`     | Task kind.                                |

## knowledge

Manage durable requirement knowledge.

```text
umbraloom knowledge [options] [command]
```

| Usage                     | Description                                       |
| ------------------------- | ------------------------------------------------- |
| `add [options] <title>`   | Add a knowledge entry from inline text or a file. |
| `list [options]`          | List knowledge entries.                           |
| `show <knowledgeId>`      | Show a knowledge entry.                           |
| `confirm <knowledgeId>`   | Mark a knowledge entry as confirmed.              |
| `supersede <knowledgeId>` | Mark a knowledge entry as superseded.             |

### `knowledge add <title>`

| Option                  | Description                                                               |
| ----------------------- | ------------------------------------------------------------------------- |
| `-f, --file <path>`     | Read content from a text file.                                            |
| `--content <text>`      | Inline knowledge content.                                                 |
| `-k, --kind <kind>`     | Knowledge kind (default: `note`).                                         |
| `-s, --status <status>` | Status: `candidate`, `confirmed`, or `superseded` (default: `candidate`). |
| `-d, --delivery <id>`   | Delivery ID (defaults to the branch-bound delivery).                      |
| `-c, --core`            | Core-wide knowledge instead of delivery-scoped.                           |

### `knowledge list`

| Option                  | Description            |
| ----------------------- | ---------------------- |
| `-s, --status <status>` | Filter by status.      |
| `-d, --delivery <id>`   | Filter by delivery ID. |
| `-k, --kind <kind>`     | Filter by kind.        |

## recall

Search archived deliveries, specs, sources, and knowledge.

```text
umbraloom recall [options] <query>
```

| Option                | Description                          | Default |
| --------------------- | ------------------------------------ | ------- |
| `-a, --all`           | Include active deliveries.           |         |
| `-c, --candidates`    | Include candidate knowledge entries. |         |
| `-l, --limit <count>` | Maximum number of hits.              | `20`    |

## host

Manage host integrations.

```text
umbraloom host [options] [command]
```

| Usage              | Description                                                                    |
| ------------------ | ------------------------------------------------------------------------------ |
| `list`             | List available host adapters.                                                  |
| `skills`           | List built-in capability skills available for host injection.                  |
| `install <hostId>` | Install or refresh workflow commands or skills and capability skills globally. |
| `init [hostId]`    | Copy full project-level host content for a globally installed host.            |
| `status [hostId]`  | Show global host integration state.                                            |
| `remove <hostId>`  | Remove a global host integration.                                              |

Available host IDs are `claude-code`, `codex`, `qoder`, `deepseek-harness`, `cursor`, `copilot-cli`, `gemini-cli`, `windsurf`, `opencode`, `kiro`, `junie`, and `factory-droid`. Hosts without a native command surface install workflow actions as skills. See [Supported Agents](supported-agents.md).

Host installation is global and does not require a Core or project. Branches bind to a Delivery with `umbraloom delivery use`; see [Host Adapters and Global Capability Skills](hosts-and-skills.md).

`host init` is the project-level compatibility mode. It requires the host to be installed globally and a project target; when no project pointer exists, the current directory is used. It copies the full workflow and capability skill set into the project-level host directories and records project state under `.umbraloom/hosts/`. Use `umbraloom host init --all` for every globally installed host. If a requested host is not installed globally, the CLI exits with guidance to run `umbraloom host install <hostId>` first.

Only `host init` takes a command-specific option: `--all`.

## status

Show the current Core, project, branch, bound Delivery, and business logic.

```text
umbraloom status [options]
```

## doctor

Check the local index, Cores, and project pointer.

```text
umbraloom doctor [options]
```

## help

Display help for a command.

```text
umbraloom help [command]
```
