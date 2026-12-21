---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': minor
---

Parallel branches and joins. Two or more connections from one output run their branches at the same time, taking turns a step each; a branch that waits, or backs off before a retry, steps aside while the others go on, its wait in the new `run.waits`. A Merge with `mode: "all"` waits for every branch that can still reach it and lists them in `joined`; `"first"` continues with the first and ends later ones there. New events `branch.started` and `branch.ended`; `decide()` takes `nodeId` when several approvals wait; a wait ending while another branch's step runs no longer makes that step run again. Storage adapters declare `multipleWaits` once they find waits in `run.waits`; the memory and Postgres adapters do (Postgres schema version 3). Definitions that use it list `parallelBranches` in `requires`; parallel branches inside a loop are refused with `parallel.loop`. The editor connects a used output to another step as a parallel branch, and the run inspector shows every pending wait and decides the selected step's approval (`onDecide` gets its `nodeId`).
