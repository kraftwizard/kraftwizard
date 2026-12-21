---
'@kraftwizard/workflow-core': minor
---

An `error` connection out of End — or any step with no outputs — is now refused by `validate()` as `edge.fromEnd`. End finishes the run, so nothing can follow it; such a connection never ran. A definition that has one no longer starts, activates or publishes: remove the connection.

**Migrating:** before upgrading, run `validate()` over your stored definitions and look for `edge.fromEnd`. Remove those connections and publish again; they never ran, so no run changes. Until then, a definition that has one can't start, activate or publish.
