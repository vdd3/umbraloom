---
name: 'umbraloom-guide'
description: 'Use when the user mentions Umbraloom, asks how to use it, or asks to start delivery work; follow the setup, branch, business-logic, Change, and archive sequence.'
---

# Umbraloom guide

Use this skill as the entry point for Umbraloom work. Host command names vary, but the CLI is always `umbraloom`.

1. If the `umbraloom` CLI is missing, tell the user to install it with `npm install -g @umbraloom/cli`. Do not guess at alternatives or edit Core files directly.
2. If Umbraloom commands or skills are not visible in this project, ask the user to run `umbraloom host init --all` (or `umbraloom host init <host-id>`) to copy the project-level host content. If no host is installed globally, tell the user to run `umbraloom host install <host-id>` first.
3. Run `umbraloom status` and load `umbraloom-preflight`. Confirm the Core, project, branch, branch-bound Delivery, and business logic version.
4. Follow the current context:
   - No Core or attached project: follow the setup workflow. Ask the user before creating or joining a Core, and before creating a Delivery.
   - No business logic baseline for the current project: analyze the complete project codebase, specs, and documentation, then apply an initialization business delta. Read `umbraloom business show` for the current version and use the documented delta format in the Umbraloom repository's `docs/business-logic.md`.
   - No Delivery bound to the current branch: ask the user which Delivery to use. After confirmation, run `umbraloom delivery use <delivery-id>`. Do not reuse a Delivery from another branch.
   - Otherwise run `umbraloom business show` and use the latest business logic for the current project.
5. Use the Change lifecycle for work: `umbraloom change create`, `change apply`, `change revise` when user feedback arrives, and `change verify`. Use your own tools for code, tests, and remote sources; use `umbraloom` for Core writes.
6. At archive time, update the overall business logic first. Read `umbraloom business show --all`, analyze the delivery's final specs, code, tests, and evidence, apply the business delta, then run `umbraloom delivery archive <delivery-id> --note <summary>` when a completion note is available.
7. If a host command or skill is missing, use the equivalent `umbraloom` CLI command. Never edit, move, or delete Core files directly.

When the user asks how to use Umbraloom, describe this sequence in their language and offer to run the preflight check. Ask for explicit confirmation before creating or joining a Core, creating a Delivery, binding a Delivery to a branch, or archiving.
