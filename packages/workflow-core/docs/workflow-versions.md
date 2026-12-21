# Workflow versions

A run always finishes on the version it started on: it records the version
number and the definition's hash. This page covers what a host can
do around that — compare versions, see who is waiting before publishing, move
waiting runs to a new version on purpose, and run a failed run again on the
current version.

## Compare two versions

`diffDefinitions(a, b)` lists everything that differs: steps added and
removed, steps changed — type, name, options and each setting by path, such as
`settings.conditions.0.right` — steps that only moved, connections added and
removed (matched by where they go, not their IDs), and the workflow's own
fields: name, description, settings, notes and groups, saved tests.

```ts
import { diffDefinitions, type WorkflowDefinition } from '@kraftwizard/workflow-core';

declare const v3: WorkflowDefinition;
declare const v4: WorkflowDefinition;

const diff = diffDefinitions(v3, v4);
for (const step of diff.changed) for (const c of step.changes) console.log(step.id, c.path, c.before, '→', c.after);
```

The editor's Versions panel shows the same diff and can mark changed steps on
the canvas.

## Before publishing: runs in flight

`runtime.inFlight(tenantId, workflowId, definition)` names the steps that
waiting or paused runs sit at and that `definition` removes or changes, with
how many runs wait at each and on which versions. Moving a step on the canvas
doesn't count. Those runs carry on, on their own version; pass the function to
the editor's `inFlight` prop and its publish dialog lists them.

## Move waiting runs to a new version

Never automatic: `runtime.migrateRuns()` is an explicit operation, and each
run it moves gets an audit event (`run.migrated`) and a `run.migrated` event.

```ts
import { createRuntime, MemoryQueue, MemoryStorage, type WorkflowDefinition } from '@kraftwizard/workflow-core';

declare const v5: WorkflowDefinition;
const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });

const { migrated, skipped } = await runtime.migrateRuns('acme', {
  workflowId: 'wf_spend',
  to: v5,
  // Old step ID → new; an ID not listed stays the same.
  mapping: { approve: 'manager_approval' },
  by: 'ada@acme.com',
});
for (const s of skipped) console.log(`${s.runId} stays: ${s.reason}`);
```

Only waiting and paused runs move — never one a worker is running. A run
moves only if every step it is waiting, paused or looping at is in the new
version as the same kind of step; otherwise it stays on its version, and
`skipped` says why. A moved run keeps its outputs (renamed by the mapping) and
its open wait, approval links included, and records where it came from in
`migratedFrom`. Pass `runIds` to move only some.

## Run again on the current version

`runtime.retry()` re-runs a failed run from the failed step on its own
version. `runtime.rerun(tenantId, runId, { by })` instead starts a
new run with the same input on the workflow's active version — or the
`definition` you pass — after you have fixed the cause. The new run records the
run it repeats and that run's version in `rerunOf`, and its own version as
every run does. The run inspector offers it with `onRerun`.

## Environments and Git

Keep development, staging and production as separate places a workflow is
active — separate tenants on one runtime, or separate runtimes — and move a
version between them with no hand edits. Most of a definition already
travels unchanged: `{{env.X}}` and `{{secrets.X}}` resolve to each
environment's own values. App connections are the exception, because a step
stores a connection's ID; `promote()` maps them and reports any it can't:

```ts
import { createRuntime, MemoryQueue, MemoryStorage, promote, type WorkflowDefinition } from '@kraftwizard/workflow-core';

declare const v4: WorkflowDefinition;
const production = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });

const { definition, changes, missing } = promote(v4, { connections: { conn_crm_staging: 'conn_crm_prod' } });
if (missing.length) throw new Error(`No production connection for ${missing.join(', ')}`);
console.log(changes); // ['post: connection conn_crm_staging → conn_crm_prod']
await production.activate(definition, { tenantId: 'acme', by: 'ada@acme.com' });
```

The editor offers **Promote to …** on each version when you pass
`environments`, the current `environment` and `onPromote`.

To keep definitions in Git, implement `GitAdapter` — `read(dir)` and
`commit(files, message)` — over your Git hosting, and use the
`@kraftwizard/workflow-core/git` entry. Files are `workflows/<id>.json` in
stable JSON (sorted keys, two-space indents), so a review shows only what
changed. `pushToGit` commits only definitions that differ, and nothing when
none do; `pullFromGit` reads them back, migrated and validated, with any file
that doesn't parse or validate in `problems`. The runtime ships no Git client
and calls no service; `memoryGit()` in `@kraftwizard/workflow-core/testing` is
an in-memory fake for tests.

```ts
import { pullFromGit, pushToGit, type GitAdapter } from '@kraftwizard/workflow-core/git';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';

declare const git: GitAdapter;
declare const published: WorkflowDefinition[];

await pushToGit(git, published, { message: 'Publish lead routing v4' });
const { definitions, problems } = await pullFromGit(git);
console.log(definitions.length, problems);
```
