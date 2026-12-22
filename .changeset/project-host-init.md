---
'@umbraloom/hosts': minor
'@umbraloom/cli': minor
---

Add project-level host initialization. `umbraloom host init <host-id>` and `host init --all` copy the full workflow and capability skill set into project-scoped host directories for globally installed hosts, while `umbraloom init --host <host-id>` provides a convenience path. Missing global installations produce install guidance, and project state is recorded under `.umbraloom/hosts/`.
