---
name: 'umbraloom-preflight'
description: 'Use before any Umbraloom command to verify the current Core, project, Git branch, bound Delivery, and latest business logic.'
---

# Preflight check

Before running any Umbraloom operation, check the current context.

1. Run `umbraloom status`.
2. Confirm the output shows:
   - a Core;
   - the current project;
   - the current Git branch;
   - the Delivery bound to that branch.
3. If no project is attached, follow the setup workflow. Do not assume the current directory is managed.
4. If the current branch has no bound Delivery, stop and ask the user which Delivery to use. After confirmation, run `umbraloom delivery use <delivery-id>`.
5. Run `umbraloom business show` and load the latest business logic for the current project.
6. If the current project is not initialized in the business logic, follow the setup/initialization workflow before working on delivery changes.
7. Do not reuse a Delivery from another branch or from an earlier conversation without checking the current context.
8. If `umbraloom status` fails, run `umbraloom doctor` and report the result.
