---
'@kraftwizard/workflow-core': patch
---

A run can carry the host's own reference. `StartOptions.hostRef`, or a `{ hostRef }` that `beforeStart` returns, is kept on `run.hostRef` and on every event's `hostRef`, `run.queued` first, for runs the runtime starts itself (schedule ticks) as well. It's opaque, at most 200 characters, and not inherited by the runs a run starts. Both adapters keep it, and the durability conformance suite checks it.

A run the host's pause switch holds says so: `run.held` is `true` until it's resumed or cancelled. The run list shows it as Held without the host reading its events.
