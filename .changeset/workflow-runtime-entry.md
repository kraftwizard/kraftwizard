---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': patch
---

A new entry, `@kraftwizard/workflow-core/runtime`, holds `createRuntime` and the in-memory adapters alone. The editor now loads it on its first dry run instead of up front, so a page that only edits workflows loads 105 kB of the workflow packages rather than 129 kB (gzipped, without React, React Flow or the forms packages). The main entry still exports everything.
