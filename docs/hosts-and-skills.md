# Host Adapters and Global Capability Skills

Host adapters connect supported Agents to Umbraloom. They generate host-native commands or skills and capability skills at user scope. The engine and CLI remain deterministic and model-free; the host Agent performs semantic work.

Install the CLI with `npm install -g @umbraloom/cli`, or use `node packages/cli/dist/index.js` from a built checkout in place of `umbraloom` in the examples below. The generated host commands invoke an `umbraloom` executable, so install the CLI on `PATH` before using them.

## Host integration model

Host adapters ship in `@umbraloom/hosts`. The engine does not depend on any supported Agent; the CLI composes the host service with the user-level host directories.

All generated host files are global:

- Generated command files and capability skills live under user-level host directories.
- `$UMBRALOOM_HOME/hosts/<host-id>.yaml` records the directories managed by that host integration.
- Installing, refreshing, and removing an integration only manages paths recorded in that state file. It refuses to overwrite an existing directory that it does not own.
- `host install` does not require a Core or an attached project. It can be run from any directory.

The full list of built-in adapters, user-level directories, and invocation examples is in [Supported Agents](supported-agents.md). Claude Code and Qoder install native user commands plus capability skills. Codex, DeepSeek Harness, and the direct-use agents install workflow actions and capability skills as `SKILL.md` folders. DeepSeek Harness command skills set `disable-model-invocation: true` and `user-invocable: true`; the other skill-based hosts use standard `name` and `description` frontmatter.

## Commands

The built-in hosts install these command surfaces. `umbraloom-guide` is the entry point for direct-use Agents, `setup` handles workspaces that are not yet attached, and `umbraloom-preflight` handles context checks.

| Command   | Purpose                                                                                             |
| --------- | --------------------------------------------------------------------------------------------------- |
| `setup`   | Create or join a Core, attach the current project, initialize business logic, and select a Delivery |
| `status`  | Inspect the Core, project, branch, bound Delivery, business logic, specs, and open work             |
| `recall`  | Search archived requirement memory, specs, sources, and knowledge                                   |
| `stage`   | Inspect the stage template and recommended specification kinds                                      |
| `propose` | Draft a change proposal for the branch-bound Delivery                                               |
| `apply`   | Accept a proposal, mark it applied, and start implementation                                        |
| `revise`  | Revise an active change's targets or task plan from user feedback                                   |
| `verify`  | Verify an applied change and merge its targets into current specs                                   |
| `archive` | Update business logic and archive a completed delivery                                              |

The commands are the same for every host; invocation differs:

- Claude Code: `/umbraloom:setup`, `/umbraloom:status`, `/umbraloom:propose`, and so on.
- Codex: `$umbraloom-setup`, `$umbraloom-status`, `$umbraloom-propose`, and so on.
- Qoder: `/umbraloom:setup`, `/umbraloom:status`, `/umbraloom:propose`, and so on.
- DeepSeek Harness: `/umbraloom-setup`, `/umbraloom-status`, `/umbraloom-propose`, and so on.
- Skill-only hosts: invoke `umbraloom-guide`, `umbraloom-preflight`, and `umbraloom-<command>` skills when the host exposes skill invocation; otherwise ask the Agent to use Umbraloom. See [Supported Agents](supported-agents.md).

The generated prompts follow the Core-led workflow:

- `setup` can run before a Core exists. It is the path for creating or joining a Core, attaching the current project, and seeding the first business logic baseline.
- Before any Umbraloom operation, use the `umbraloom-preflight` skill, run `umbraloom status`, and check the branch-bound Delivery. If no Delivery is bound to the current branch, ask the user which Delivery to use and run `umbraloom delivery use <delivery-id>`.
- `propose`, `apply`, `revise`, and `verify` use the branch-bound Delivery. Stale specifications, plan coverage, task completion, and evidence are advisory and never block verification or archive.
- `archive` reads the current business logic, applies a delivery-scoped Business Logic delta using the final specs, code, tests, and evidence, and then archives the delivery. See [Business Logic](business-logic.md).
- The host prompts do not edit Core files directly. They use their own tools, MCP servers, CLI commands, and skills to read remote sources, inspect files, edit code, and run tests.

## Capability skills

Global `host install` installs the built-in capability skills. They are command-independent instructions that host agents can load when relevant; workflow commands remain explicit user-invoked actions.

| Skill                   | Use for                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `umbraloom-guide`       | Entry point for direct-use Agents: context, setup, branch binding, Business Logic, Changes, archive |
| `umbraloom-preflight`   | Checking Core, project, branch, bound Delivery, and business logic before any Umbraloom operation   |
| `umbraloom-core-access` | Locating the local Core with `umbraloom core path`, reading its layout, and read-only rules         |
| `umbraloom-memory`      | Recall, knowledge curation, source/snapshot access, and verification evidence                       |
| `umbraloom-delivery`    | Stage-template guidance, business-logic updates, spec impact, live Change plans, and archive        |
| `umbraloom-sync`        | Refreshing or pushing a local Core replica and resolving sync conflict workspaces                   |

The source for these skills lives at the repository root in `skills/<skill-name>/SKILL.md`; see [Built-in Skills](../skills/README.md). The `@umbraloom/hosts` build copies that directory into `dist/skills`, and `host install` injects each skill into the host's user skill directory.

`umbraloom host skills` lists the built-in capability skills without requiring an attached project. To add or change a built-in skill, add or edit its folder and `SKILL.md`; no TypeScript registry or code change is required. The folder name must match the frontmatter `name`.

`umbraloom host status` lists the globally installed capability skills. Compatible hosts may select them by description; users can invoke commands explicitly.

## Usage

```bash
# Once per machine, per host; no Core or project required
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

Global installation is the only supported host integration scope. Project-local host installation and semantic-skill host export were removed in this iteration; there is no migration layer.

Branch selection is stored per Core, project, and branch. A branch binds at most one Delivery, and one Delivery can bind multiple branches. Use `umbraloom delivery use <delivery-id>` on each branch explicitly. `delivery create` does not bind automatically.

`umbraloom status` prints the branch and bound Delivery. `host status` prints managed global command surfaces and capability skills.

## Boundaries

The current host integration does not include:

- project-local host artifacts;
- semantic-skill modules or host skill export;
- loading installable host-adapter modules from the module store;
- remote module catalogs;
- built-in provider authentication, permissions, or platform-specific connectors;
- automatic knowledge extraction or vector-based recall.

Business logic extraction is a host-agent semantic task. The engine validates, versions, applies, and stores the resulting business delta; see [Business Logic](business-logic.md).
