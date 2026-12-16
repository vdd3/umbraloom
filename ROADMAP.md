# Roadmap

Umbraloom is built phase by phase. Each phase first lands a framework (contracts, package boundaries, CLI surfaces, empty implementations, and test skeletons) and only then fills in behavior. The next phase begins after the previous phase is reviewed.

| Phase | Focus                                                                                      | Status      |
| ----- | ------------------------------------------------------------------------------------------ | ----------- |
| P0    | Engineering scaffold, CLI foundation, test kit, open-source baseline                       | Done        |
| P1    | Index, Core, storage provider, personal/team modes, project attachment                     | Done        |
| P2    | Delivery, specs, change lifecycle, events, knowledge, delivery selection                   | Done        |
| P3    | Module system, module store, version pinning                                               | Done        |
| P4    | Claude Code, Codex, Qoder, and DeepSeek Harness adapters, semantic skills                  | Done        |
| P5    | Stage workflow, framework-first delivery, re-entry from any stage                          | Done        |
| P6    | Source snapshots, local import/watch, project onboarding, typed stage specs                | Done        |
| P7    | Knowledge lifecycle, cross-archived recall, evidence, custom stage plans, archive notes    | In progress |
| P8    | Host-driven external source adapters (research pending; Yuque, Feishu, DingTalk, meetings) | Planned     |
| P9    | Module catalog and optional remote backends                                                | Planned     |

P0–P7 form the current requirement delivery loop. P8 is intentionally deferred pending research into the right host-driven integration model; P9 follows after the core flow is stable.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow and [docs/adr](docs/adr) for recorded design decisions.
