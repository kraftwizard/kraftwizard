---
'@kraftwizard/workflow-core': patch
---

`beforeStart` is told what started each run: `source` is `manual`, `form`, `webhook`, `schedule`, `event`, `email`, `record`, `replay`, `rerun`, `errorPath` or `subworkflow`, with `replayOf`, `rerunOf`, `errorPathOf` or `parent` naming the run it came from. A host can stop new starts at a plan's limit without refusing what runs already in flight start. `StartOptions.source` lets a host say what started a run it starts itself; new types `StartInfo` and `StartSource`.

A schedule tick that `beforeStart` refuses with `QuotaError` now passes, as the docs said: the schedule moves on, and the tick no longer starts once the limit lifts.

**Migrating:** a `beforeStart` that compares its argument as a whole (`toEqual`, a spread into a log record) now sees the new fields. A host that relied on a refused tick starting later, once its limit lifted, should start it itself.
