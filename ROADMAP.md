# Roadmap

Umbraloom is built phase by phase. Each phase first lands a framework (contracts, package boundaries, CLI surfaces, empty implementations, and test skeletons) and only then fills in behavior. The next phase begins after the previous phase is reviewed.

| Phase | Focus                                                                    | Status      |
| ----- | ------------------------------------------------------------------------ | ----------- |
| P0    | Engineering scaffold, CLI foundation, test kit, open-source baseline     | In progress |
| P1    | Index, Core, storage providers, personal/team modes                      | Planned     |
| P2    | Delivery, specs, change lifecycle, events, knowledge, delivery selection | Planned     |
| P3    | Module system, module store, version pinning                             | Planned     |
| P4    | Claude Code and Codex adapters, semantic skill foundation                | Planned     |
| P5    | Stage workflow, framework-first delivery, re-entry from any stage        | Planned     |
| P6    | Local directory and inbox listening                                      | Planned     |
| P7    | External source connectors (Yuque, Feishu, DingTalk, Tencent Meeting)    | Planned     |
| P8    | Module catalog and optional remote backends                              | Planned     |

P0–P4 form the base delivery loop. P0–P6 are the v0 scope. P7 and P8 follow after the core flow is stable.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow and [docs/adr](docs/adr) for recorded design decisions.
