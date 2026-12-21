---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': minor
---

Environments and Git sync. `promote(definition, { connections })` copies a version to another environment by mapping its app connection IDs — `{{env.X}}` and `{{secrets.X}}` already resolve per environment — and lists any connection it can't map. The new `@kraftwizard/workflow-core/git` entry keeps definitions in Git as stable JSON through a `GitAdapter` the host implements: `pushToGit` commits only what changed, `pullFromGit` reads them back migrated and validated. `memoryGit()` in `./testing` is an in-memory fake. In the editor, with `environments`, `environment` and `onPromote`, each version offers Promote to the other environments.
