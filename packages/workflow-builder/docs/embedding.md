# Embedding the workflow builder

How to put the KraftWizard workflow editor, run list and run inspector into
your app, and the backend they need. Two complete apps go with this guide,
in the `examples/` folder of the KraftWizard sdk's source:

- `examples/workflow-vite` — Vite + React, with a stand-in backend in the
  browser. `npm run dev`.
- `examples/workflow-next` — Next.js App Router, with route handlers on the
  runtime and signed webhooks. `npm run dev`.

The editor stores nothing and calls no server. You own drafts, versions,
runs, accounts and permissions; the editor asks for them through props and
callbacks. The runtime ([`@kraftwizard/workflow-core`](../../workflow-core),
MIT) runs on your server.

## Install

```bash
npm install @kraftwizard/workflow-builder @kraftwizard/workflow-core @kraftwizard/forms-core
```

`@kraftwizard/workflow-core` and `@kraftwizard/forms-core` are peer
dependencies, so an app that also renders KraftWizard forms has one copy of
each.

React 18 or 19. The builder is client-only and its bundle starts with
`"use client"`, so a Next.js server component can import it directly.

## Styles

Import the stylesheet once, anywhere in your client code:

```ts
import '@kraftwizard/workflow-builder/styles.css';
```

It holds everything the editor needs — React Flow's base styles and the
forms renderer's field styles included — and every rule is scoped to the
components' root, `.kw-root`. Nothing applies to the rest of your page, and
the editor doesn't rely on your reset. Give the editor a height: a number
(pixels) or any CSS length in `height`, or `height="100%"` inside a sized box.

## Vite + React

Install the two packages, import the stylesheet, and render the editor. This
is the whole of a working page; the callbacks call your API.

```tsx
import { useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { WorkflowBuilder, type WorkflowBuilderHandle } from '@kraftwizard/workflow-builder';
import '@kraftwizard/workflow-builder/styles.css';

function AutomationEditor() {
  const editor = useRef<WorkflowBuilderHandle>(null);
  return (
    <WorkflowBuilder
      ref={editor}
      licenseKey={licenseKey} // e.g. import.meta.env.VITE_KW_LICENSE_KEY
      definition={definition}
      revision={3}
      chrome="full"
      height="calc(100vh - 64px)"
      sampleInput={{ name: 'Ada Lovelace', email: 'ada@example.com', company: 'Acme' }}
      onSave={(def, { baseRevision, force }) => api.saveDraft(def, baseRevision, force)}
      onPublish={(def, { note }) => api.publish(def, note)}
      versions={api.versions}
      onTestRun={(request, { onEvent }) => api.testRun({ ...request, onEvent })}
    />
  );
}

createRoot(document.getElementById('root')!).render(<AutomationEditor />);
```

The Vite example adds the run list and
inspector, two accounts on different plans, connections and data sources,
and a backend module whose functions stand in for API calls.

## Next.js (App Router)

Three parts: a server component that loads the draft, a client component
with the editor, and route handlers that run the runtime.

**The page** loads the draft on the server and passes it down:

```tsx
import type { ReactElement } from 'react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';

// The client component below, from './automation-screen'.
declare function AutomationScreen(props: { workflowId: string; definition: WorkflowDefinition; revision: number }): ReactElement;
declare function loadDraft(tenantId: string, id: string): Promise<{ definition: WorkflowDefinition; revision: number }>;
declare function currentTenant(): Promise<string>;

export const dynamic = 'force-dynamic';

export default async function Page() {
  const draft = await loadDraft(await currentTenant(), 'wf_leads');
  return <AutomationScreen workflowId="wf_leads" definition={draft.definition} revision={draft.revision} />;
}
```

**The client component** holds the editor. It is the only file that needs
`'use client'`:

```tsx
'use client';
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import '@kraftwizard/workflow-builder/styles.css';

export function AutomationScreen({ workflowId, definition, revision }: { workflowId: string; definition: WorkflowDefinition; revision: number }) {
  const url = `/api/workflows/${workflowId}`;
  const send = async (path: string, method: string, body: unknown) => {
    const res = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json();
    if (res.status === 409 && json.conflict) throw json; // the editor shows its conflict dialog
    if (!res.ok) throw new Error(json.error);
    return json;
  };
  return (
    <WorkflowBuilder
      licenseKey={process.env.NEXT_PUBLIC_KW_LICENSE_KEY}
      definition={definition}
      revision={revision}
      chrome="full"
      height="calc(100vh - 64px)"
      onSave={(def, { baseRevision, force }) => send(url, 'PUT', { definition: def, baseRevision, force })}
      onPublish={(def, { note }) => send(`${url}/publish`, 'POST', { definition: def, note })}
    />
  );
}
```

**The runtime** is created once per server process. Next.js can load a
module more than once (per route bundle, and on every reload in
development), so keep the instance on `globalThis`. In production, use the
Postgres adapters and run workers in their own process; for a small app, one
`work()` loop started with the runtime is enough:

```ts
import { createRuntime, createWebhookHandler, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

function create() {
  // Production: postgresStorage(pool) and postgresQueue(pool) from '@kraftwizard/workflow-core/postgres'.
  const storage = new MemoryStorage();
  const queue = new MemoryQueue();
  const runtime = createRuntime({ storage, queue, credentials });
  const workers = runtime.work({ concurrency: 5 });
  return { runtime, storage, workers, webhook: createWebhookHandler({ runtime, storage, credentials }) };
}

const holder = globalThis as typeof globalThis & { __workflows?: ReturnType<typeof create> };
export const workflows = () => (holder.__workflows ??= create());
```

**Route handlers** are plain `Request` → `Response` functions. Read the
account from your session, never from the request body:

```ts
import { InvalidDefinitionError, createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });
declare function currentAccount(request: Request): Promise<{ tenantId: string; user: string; canPublish: boolean }>;
declare function nextVersion(tenantId: string, workflowId: string): Promise<number>;

// app/api/workflows/[id]/publish/route.ts
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const account = await currentAccount(request);
  if (!account.canPublish) return Response.json({ error: 'Not allowed' }, { status: 403 });
  const { definition, note } = (await request.json()) as { definition: { id: string }; note: string };
  if (definition.id !== id) return Response.json({ error: 'Wrong workflow' }, { status: 400 });
  const version = await nextVersion(account.tenantId, id);
  try {
    // Validates (your allowlist included) and turns the version's webhook, schedule or event listener on.
    await runtime.activate({ ...definition, version }, { tenantId: account.tenantId, by: account.user });
  } catch (err) {
    if (err instanceof InvalidDefinitionError) return Response.json({ error: err.message, issues: err.issues }, { status: 422 });
    throw err;
  }
  // …save the version and its note in your own tables…
  return Response.json({ version, note });
}
```

The Next.js example has every route —
draft, publish, versions, activation, live test runs, runs, run actions and
the webhook — with the logic in plain modules its tests call directly.

## Vue, Angular and plain JavaScript

`@kraftwizard/workflow-builder/element` defines the editor, the run list and
the run inspector as custom elements: `<kw-workflow-builder>`,
`<kw-run-list>` and `<kw-run-inspector>`. They take the same props and fire
the same callbacks as the React components, so the rest of this guide applies
as written. React and React DOM are still peers: install them alongside
(the elements render with them; your app doesn't need to use React).

```ts
import { defineWorkflowElements } from '@kraftwizard/workflow-builder/element';
import '@kraftwizard/workflow-builder/styles.css';

defineWorkflowElements(); // or defineWorkflowElements({ prefix: 'acme' }) for <acme-workflow-builder>

const editor = document.createElement('kw-workflow-builder');
editor.definition = definition;
editor.setAttribute('locale', 'fr');
editor.onSave = async (def) => {
  await fetch('/api/workflows', { method: 'PUT', body: JSON.stringify(def) });
};
editor.addEventListener('kw-select', (e) => console.log('selected', (e as CustomEvent<string | null>).detail));
document.body.append(editor);
editor.fit();
```

- **Props** are properties of the element (`editor.definition = …`).
  The editor reads `definition` once, as in React, but setting it again on
  the element replaces the workflow, as `setDefinition` does, so a framework
  that binds properties after attaching the element (Angular) works. Simple
  ones are attributes too: `locale`, `dir`, `theme`, `accent`, `height` (a
  bare number is pixels), `chrome`, `wheel`, `license-key`, `read-only`,
  `environment`, `sample-label`, `show-run-panel`, `require-test-cases`;
  `step-id` and `selected-id` on the run screens.
- **Callbacks** fire as DOM events named after them: `onSelect` is
  `kw-select`, `onSampleInputChange` is `kw-sample-input-change`. The event's
  `detail` is the callback's argument, or an array when it has several —
  except `kw-change`, whose `detail` is the definition, for two-way bindings
  (set the `onChange` property for its `source`). A
  callback whose result the component waits on (`onSave`, `onPublish`,
  `onTestRun`, the run actions) is set as a property; it fires its event too.
  As in React, a callback with neither a property nor a listener isn't passed,
  so, for example, Publish shows only once something handles `kw-publish`.
- **Handle methods** are methods of the element: `editor.getDefinition()`,
  `editor.fit()`, `list.reload()`. `validate` is both a prop and a method:
  set it to pass your validator, call it to validate.
- The element renders into itself, not a shadow root, so the stylesheet
  applies as it does for React, and it is `display: block` unless you style
  it otherwise.

In **Vue**, tell the compiler which tags are custom elements, then bind
properties with `:` and listen with `@`:

```js
// vite.config.js
import vue from '@vitejs/plugin-vue';
export default { plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('kw-') } } })] };
```

```vue
<script setup>
import { ref } from 'vue';
import fr from '@kraftwizard/workflow-builder/locales/fr';
const selected = ref(null);
</script>

<template>
  <kw-workflow-builder :definition="workflow" :messages="fr" locale="fr" @kw-select="selected = $event.detail" />
</template>
```

In **Angular**, add `CUSTOM_ELEMENTS_SCHEMA`, then bind with `[property]`
and `(kw-event)`:

```typescript
@Component({
  selector: 'app-editor',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `<kw-workflow-builder [definition]="workflow" [onSave]="save" (kw-select)="selected.set($any($event).detail)"></kw-workflow-builder>`,
})
export class EditorComponent {
  private api = inject(WorkflowService);
  workflow = this.api.current();
  selected = signal<string | null>(null);
  save = (def: WorkflowDefinition) => firstValueFrom(this.api.save(def));
}
```

Both are tested on every release: the smoke test builds a Vue app and an
Angular app against the packed package and drives them in Chromium.

## The definition and the handle

`definition` is read once, on mount. The editor keeps its own copy, with
undo history and selection, and never changes the object you passed. To
follow edits, use `onChange` (every change) or `onDirtyChange` (unsaved or
not). `onChange` gets `(definition, { source })`: `user` for an edit, undo or
redo, `load` for `setDefinition` (or the element's `definition`), `remote`
for a co-editor's edit. With `changeDebounce` (milliseconds) it is called
once the edits stop, with the latest definition, and again on unmount if a
change is still waiting. `onSelect` gets the first selected step on every
change, and `null` when the selection empties — Escape, a click on the empty
canvas, deleting the selected step. `onBeforeDelete({ steps, edges })` runs
before anything is deleted, by any key, button or the handle; return `false`
(or a promise of `false`) to keep it. To replace what's being edited — another workflow, a restored
version — call `setDefinition`, which also resets history and selection.
Mounting the editor with a new `key` does the same. To change the whole
workflow as an edit the person can undo — a change your own code worked
out, say — call `applyDefinition`: one undo step, the editor dirty, the revision
kept, nothing saved until your save runs, and a test run carries on.

```tsx
import { useRef } from 'react';
import { WorkflowBuilder, type WorkflowBuilderHandle } from '@kraftwizard/workflow-builder';

export function HostDrivenEditor() {
  const editor = useRef<WorkflowBuilderHandle>(null);
  const saveFromMyToolbar = async () => {
    if (editor.current?.validate().some((issue) => issue.level === 'error')) return;
    await editor.current?.save(); // calls onSave, handles conflicts, marks the editor saved
  };
  return (
    <>
      <button onClick={saveFromMyToolbar}>Save</button>
      <button onClick={() => editor.current?.setDefinition(definition, { revision: 1 })}>Discard changes</button>
      <WorkflowBuilder ref={editor} definition={definition} chrome="embedded" onSave={(def, o) => api.saveDraft(def, o.baseRevision, o.force)} />
    </>
  );
}
```

`chrome="embedded"` (the default) leaves Save and Publish to your own
buttons; `chrome="full"` puts them in the editor's toolbar. The handle also
has `getDefinition`, `testRun`, `fit`, `select`, `focus`, `isDirty`,
`markSaved`, `setRevision`, `publish`, `setTestInput`, `reloadVersions`,
`undo` and `redo`; `canUndo()` and `canRedo()`; `getSelection()`;
`getViewport()` and `setViewport({ x, y, zoom }, { duration })`; and
`addStep(type, { after, port, at })` (the new ID, or `null`),
`updateStep(id, { name, settings, disabled })` and `removeStep(id | ids)`,
each one undo step that the person sees, with the same checks as the
editor's own buttons.

## Saving: revisions and conflicts

Pass the draft's `revision` (any number or string your backend uses). The
editor sends it back as `baseRevision` with every save. When the stored
draft has moved on, reject with a `SaveConflict` — the newer definition,
its revision, and who saved it when. The person then chooses to load theirs
or overwrite it; overwriting calls `onSave` again with `force: true`.

```ts
import type { SaveConflict } from '@kraftwizard/workflow-builder';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';

interface Draft {
  definition: WorkflowDefinition;
  revision: number;
  savedBy: string;
  savedAt: string;
}
declare const drafts: Map<string, Draft>;

export async function saveDraft(key: string, next: WorkflowDefinition, o: { baseRevision: string | number | null; force: boolean; by: string }) {
  const current = drafts.get(key)!;
  if (!o.force && o.baseRevision != null && Number(o.baseRevision) !== current.revision) {
    const conflict: SaveConflict = { conflict: true, theirs: current.definition, revision: current.revision, by: current.savedBy, at: current.savedAt };
    throw conflict; // over HTTP: answer 409 with this body, and rethrow it in the browser
  }
  const saved = { definition: next, revision: current.revision + 1, savedBy: o.by, savedAt: new Date().toISOString() };
  drafts.set(key, saved);
  return { revision: saved.revision };
}
```

Return the new revision from `onSave`; the editor uses it as the next base.

The editor marks saved exactly the definition it sent. An edit made while
`onSave` or `onPublish` is still running stays unsaved, so `isDirty()` is
`true` and the next save sends it. If `setDefinition` loads another
definition before the result comes back, the editor drops the result: the
new definition keeps its own revision, and `save()` or `publish()` resolves
`false`.

A save that fails, other than with a conflict, or that `onSave` doesn't
answer within `saveTimeout` (30 000 ms by default; `0` waits for ever),
calls `onSaveError(error, { definition, timedOut })` — a timeout's `error.name`
is `SaveTimeoutError` — and the editor says the changes aren't saved, with
Retry, until a save goes through. Save works again straight away. An answer
that comes after the timeout still marks the definition saved, unless
another save or definition came since.

## Publishing and versions

`onPublish` gets the definition and the note the person wrote. Give it the
next version number, store it — published versions never change — and
activate it with `runtime.activate()`, which validates it and turns its
trigger on. Publishing is blocked in the editor while there are errors, but
check again on the server: `activate()` throws `InvalidDefinitionError`.

`versions` loads the Versions panel. From there a person can view a
version, restore it into the editor (`onRestoreVersion`), make it the
active one or roll back (`onActivateVersion`), and turn the workflow off
(`onDeactivateVersion`):

```tsx
import { WorkflowBuilder, type VersionInfo } from '@kraftwizard/workflow-builder';

declare function activate(version: VersionInfo): Promise<void>;
declare function deactivate(workflowId: string): Promise<void>;

export const Versioned = () => (
  <WorkflowBuilder
    definition={definition}
    onPublish={(def, { note }) => api.publish(def, note)}
    versions={api.versions}
    onActivateVersion={(version) => activate(version)}
    onDeactivateVersion={(version) => deactivate(version.definition.id)}
  />
);
```

On the server, `activate` is `runtime.activate(version.definition, { tenantId })`
and `deactivate` is `runtime.deactivate(tenantId, workflowId)`. Every run
records the version it started on.

Each version's **Compare** shows every change between it and the draft, or
another version — steps added, removed and changed down to each setting,
connections, and the workflow's own fields — and can mark the changed steps
on the canvas. `diffDefinitions(a, b)` in workflow-core is the same
diff. Pass `inFlight` and the publish dialog lists the steps that runs are
waiting at and this version removes or changes, with how many runs wait at
each: on the server, `runtime.inFlight(tenantId, workflowId, definition)`.
With `environments`, the current `environment` and `onPromote`, each version
offers **Promote to …** the other environments; see
[workflow versions](../../workflow-core/docs/workflow-versions.md#environments-and-git-ver-15)
in workflow-core for `promote()` and Git sync.

## Test runs

**Dry runs** need nothing from you: the editor runs the workflow in the
browser with the same runtime, and steps that call outside services return
sample output (from their output schema, or from `samples`). Set the test
input with `sampleInput`; for your own logic steps, pass their handlers in
`handlers`. A Manual start with an input form asks that form for the
test input, drawn by the form renderer as an approval's decision form is,
in place of the JSON box; with no input yet, a test run starts with answers
that pass the form (`sampleDecisionValues`).

**Live test runs** run the editor's current definition on your server, in
test mode, with real handlers. Pass `onTestRun`; the editor asks the person
to confirm before the first one. On the server, call `runtime.test()` with
`testMode: 'live'` and stream the events back so the canvas fills in as
steps finish:

```ts
import { migrate } from '@kraftwizard/workflow-core';
import type { TestRunRequest } from '@kraftwizard/workflow-builder';

declare function currentTenant(request: Request): Promise<string>;

// app/api/workflows/[id]/test-runs/route.ts — newline-delimited JSON: events, then the run.
export async function POST(request: Request) {
  const tenantId = await currentTenant(request);
  const body = (await request.json()) as TestRunRequest;
  const definition = migrate(body.definition).definition;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (message: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(message)}\n`));
      try {
        const run = await runtime.test(definition, body.input, {
          tenantId,
          testMode: 'live',
          outcomes: body.outcomes, // the outcome chosen for each approval or wait
          pins: body.pins, // outputs pinned in the editor, used instead of running those steps
          breakpoints: body.breakpoints, // steps to pause before
          // Only this test run's own events arrive here.
          onEvent: (event) => send({ event }),
        });
        send({ run });
      } catch (err) {
        send({ error: err instanceof Error ? err.message : String(err) });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { 'content-type': 'application/x-ndjson' } });
}
```

**Breakpoints**. A step's pause button makes test runs stop before
it, with the run's state held, and the run panel offers Continue and Stop.
Dry runs continue in the browser. For live runs, pass `onContinueTestRun`
and call `runtime.continueTest(tenantId, run.id, { stop: action === 'stop', onEvent })`
on the server; without it, a paused live run can't continue from the editor.

**Saved tests**. The Tests panel saves the last test run as a case
in the definition's `tests` — its input, chosen outcomes and pins, the steps
it ran and skipped, and how it ended — and runs them all as dry runs. With
`requireTestCases`, publishing runs them first and stops when one fails. On
the server, `runtime.runTestCases(definition, { tenantId })` does the same.


In the browser, read the stream, pass each event to `onEvent`, and resolve
with the run. Abort the fetch with the `signal` the editor gives you — it
fires when the person cancels:

```ts
import type { TestRunRequest } from '@kraftwizard/workflow-builder';
import type { RunEvent, RunRecord } from '@kraftwizard/workflow-core';

export async function testRun(request: TestRunRequest, { onEvent, signal }: { onEvent: (e: RunEvent) => void; signal: AbortSignal }): Promise<RunRecord> {
  const res = await fetch('/api/workflows/wf_leads/test-runs', { method: 'POST', body: JSON.stringify(request), signal });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) throw new Error('The test run ended without a result');
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    for (const line of lines.filter(Boolean)) {
      const message = JSON.parse(line) as { event?: RunEvent; run?: RunRecord; error?: string };
      if (message.event) onEvent(message.event);
      if (message.error) throw new Error(message.error);
      if (message.run) return message.run;
    }
  }
}
```

A test run that reaches an approval or a wait without a chosen outcome comes
back `waiting`; it continues like any run (below). Test runs are kept with
`mode: 'test'` and show in the run list under their own filter.

## Run list and run inspector

`<RunList>` pages and filters the runs you load; `<RunInspector>` draws one
run on the canvas of the version it ran. Load the run's definition from
storage by its `definitionHash`, and its events for the timeline:

```ts
import type { RunListLoadRequest, RunListPage } from '@kraftwizard/workflow-builder';
import type { RunFilter } from '@kraftwizard/workflow-core';

const DAY = 86_400_000;
const RANGES = { day: DAY, week: 7 * DAY, month: 30 * DAY, ever: 0 };

export async function listRuns(tenantId: string, workflowId: string, q: RunListLoadRequest): Promise<RunListPage> {
  const filter: RunFilter = { workflowId };
  if (q.status !== 'all') filter.status = q.status;
  if (q.mode !== 'all') filter.mode = q.mode;
  if (q.version !== 'all') filter.version = q.version;
  if (RANGES[q.range]) filter.from = new Date(Date.now() - RANGES[q.range]).toISOString();
  const page = await runtime.list(tenantId, filter, { cursor: q.cursor ?? undefined, limit: 25 });
  // Runs your pause switch holds say so (`run.held`) and show as Held, apart from runs paused by hand.
  return { runs: page.items, next: page.cursor ?? null };
}

export async function getRun(tenantId: string, runId: string) {
  const run = await runtime.get(tenantId, runId);
  if (!run) return null;
  return { run, definition: await storage.getDefinition(tenantId, run.definitionHash), events: await runtime.events(tenantId, runId) };
}
```

Run actions appear in the inspector only with `permissions.actOnRuns`, the
matching callback, and a run status that allows them. Each maps to one
runtime call; return the updated record and the inspector shows it at once:

| Inspector | Runtime |
|---|---|
| `onRetry` | `runtime.retry(tenantId, runId, by)` |
| `onSkip(run, { output, port })` | `runtime.skip(tenantId, runId, { output, port, by })` — the inspector checks the output against the failed step's schema first |
| `onCancel` | `runtime.cancel(tenantId, runId, by)` |
| `onPause`, `onResume` | `runtime.pause(…)`, `runtime.resume(…)` |
| `onDecide(run, 'approved' \| 'rejected', values?, nodeId?)` | `runtime.decide(tenantId, runId, decision, { by, values, nodeId })` — `values` are the answers to the approval's decision form, which the inspector asks for first; the runtime checks them again. `nodeId` comes when parallel branches wait for several approvals at once: the inspector offers Approve and Reject for the selected one |

`decide` works from the run ID, so your own UI needs no token. It checks that
`by` is one of the step's approvers — as a link's token is bound to its
approver — and refuses anyone else; pass `override: true` for an admin deciding
on their behalf, which the audit event records. Approval events carry the
`waitId` they belong to. The resume tokens are for the approve and
reject links in the approval email. They reach your `deliverApproval` hook
only, once the wait is saved — never an event, a log or storage, which keeps
only their hashes:

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

declare function emailApprover(to: string, runId: string, approveUrl: string, rejectUrl: string): Promise<void>;

export const approvalsRuntime = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  approvalLink: ({ token, decision }) => `https://app.example.com/approve?t=${token}&d=${decision}`,
  deliverApproval: async (d) => {
    for (const t of d.to) if (t.links) await emailApprover(t.approver, d.runId, t.links.approve, t.links.reject);
  },
});
```

Each token is bound to the approver it was sent to: a decision made with it
is recorded — in the step's output and in the audit log — as that
approver's, whatever `by` the caller sends. A request with several approvers
 sends each their own token in `to`. A reminder (`kind: 'reminded'`)
sends new tokens to the approvers who haven't decided yet, and an escalation
(`kind: 'escalated'`) one to the person it escalated to; send each the same
way. Under the "every approver" and "a number of approvers" rules, each
decision is a vote (`approval.voted`) until the votes settle the request;
`decide` then needs `by` to be one of its approvers.

The inspector's **Export JSON** button, and its handle's `exportRun()`, give the run as one file for a support ticket, with your `sensitive` paths masked; `runtime.exportRun()` builds the same file on the server.

`subscribe` on either component keeps it live: call `onRecord` with each
changed run and return an unsubscribe function. Behind HTTP, poll, or push
from `runtime.on('*', …)` over server-sent events or a websocket.
`onUseInput` ("Test with this input") hands a run's trigger input to the
editor: `editor.current.setTestInput(input)`.

A step output too large to keep with the run is stored by reference
(`outputRef`). Pass `loadOutput` and the step's detail offers
**Load output**, which calls it with `{ runId, stepId, ref, context }` and
shows the answer masked like any other output:

```tsx
import { RunInspector } from '@kraftwizard/workflow-builder';
import type { RunRecord } from '@kraftwizard/workflow-core';

declare const run: RunRecord;
declare function fetchOutput(runId: string, ref: string): Promise<unknown>;

export const LargeOutputs = () => <RunInspector run={run} loadOutput={({ runId, ref }) => fetchOutput(runId, ref)} context={{ tenantId: 't_acme' }} />;
```

## Co-editing, presence and comments

Several people can edit one workflow at once. Pass `collab` with a
transport and who this person is; the editor merges edits itself — each
setting of each step is merged on its own, so two people changing different
things both keep their changes, and an undo never reverts someone else's. It
also shows who else is here and what they've selected, and adds a Comments
panel for threads on each step.

The transport is yours: anything that delivers a room's messages to its
other members, such as a WebSocket. Messages are plain JSON.

```tsx
import { WorkflowBuilder, type CollabAdapter } from '@kraftwizard/workflow-builder';

declare const user: { id: string; name: string };

const socketCollab: CollabAdapter = {
  join(room, onMessage) {
    const ws = new WebSocket(`wss://example.com/collab?room=${encodeURIComponent(room)}`);
    const queue: string[] = [];
    ws.onopen = () => queue.splice(0).forEach((m) => ws.send(m));
    ws.onmessage = (e) => onMessage(JSON.parse(String(e.data)));
    return {
      send: (m) => (ws.readyState === WebSocket.OPEN ? ws.send(JSON.stringify(m)) : queue.push(JSON.stringify(m))),
      leave: () => ws.close(),
    };
  },
};

export const Together = () => <WorkflowBuilder definition={definition} collab={{ adapter: socketCollab, me: user }} />;
```

Everyone joins from the same saved definition; edits since then sync, and
whoever joins later gets them from the others. Saving stays one person's
action: with co-editing, have your server accept a save whose content equals
the latest one instead of reporting a conflict. Comments pass through the
transport as `comment` messages — keep them on your server if they should
outlast the session. `createMemoryCollab()` is an in-page transport for tests
and demos.

## Operations screens

`@kraftwizard/workflow-builder/ops` holds screens for running workflows in
production. The editor doesn't load them; import only what you show. Each
takes the same `licenseKey`, `locale`, `messages` and `theme` as the editor.

```tsx
import { useState } from 'react';
import type { AuditEvent, RunRecord, WorkflowDefinition } from '@kraftwizard/workflow-core';
import type { AlertRule, AuditFilter, Insights } from '@kraftwizard/workflow-core/ops';
import { AlertRules, AuditLog, DEFAULT_ROLES, RoleManager, RunCompare, WorkflowInsights, permissionsFor, type Member } from '@kraftwizard/workflow-builder/ops';

declare const runA: RunRecord;
declare const runB: RunRecord;
declare const insightsData: Insights; // insights(runtime, tenantId, { from, to }) on your server
declare function loadAudit(filter: AuditFilter, cursor: string | null): Promise<{ items: AuditEvent[]; cursor?: string | null }>;
declare function saveRules(rules: AlertRule[]): void;

export const Operations = () => {
  const [rules, setRules] = useState<AlertRule[]>([{ kind: 'failedRuns', threshold: 3, windowMinutes: 15 }]);
  const [team, setTeam] = useState<{ roles: typeof DEFAULT_ROLES; members: Member[] }>({ roles: DEFAULT_ROLES, members: [{ id: 'u1', name: 'Ada', roleId: 'owner' }] });
  return (
    <>
      <RunCompare a={runA} b={runB} definition={definition} />
      <WorkflowInsights data={insightsData} />
      <AlertRules value={rules} onChange={(r) => (setRules(r), saveRules(r))} />
      <AuditLog load={loadAudit} />
      <RoleManager roles={team.roles} members={team.members} onChange={setTeam} />
    </>
  );
};

// The editor's permissions for the signed-in member.
export const permissions = permissionsFor('u1', DEFAULT_ROLES, [{ id: 'u1', name: 'Ada', roleId: 'owner' }]);
```

- **RunCompare** shows two runs step by step, with where the paths
  split, the steps only one ran and the outputs that differ.
- **WorkflowInsights** draws what `insights()` in workflow-core
  returns from your run history.
- **AlertRules** edits the rules you pass to `watchAlerts()`.
- **AuditLog** lists audit events from your store, with filters by
  tenant, actor, action, target and time, and exports CSV or JSON.
- **RoleManager** edits roles on the editor's four permissions and
  each member's role; `permissionsFor()` turns them into the `permissions`
  prop. It won't let the last person who can publish lose that.

See [operations](../../workflow-core/docs/operations.md) in workflow-core for
the server side.

## AI: the copilot and explaining failures

Pass your own model as `model` and the editor gains a **Copilot** panel
, and the run inspector an **Explain this failure** button on failed
runs. The editor never calls a model provider: it calls your
callback, so the account, key, model, limits and logging are yours.

A definition a model wrote, pasted into **Import JSON**, goes through
`migrate()` and `validate()` first: one with errors, such as a
connection to a step it doesn't have, shows them in the dialog and loads
only on **Import anyway**, then with its problems flagged on the canvas.

```tsx
import { WorkflowBuilder, RunInspector, type ModelAdapter } from '@kraftwizard/workflow-builder';

// Your server calls the provider; the browser never holds a key.
const model: ModelAdapter = async (request) => {
  const res = await fetch('/api/ai', { method: 'POST', body: JSON.stringify({ purpose: request.purpose, system: request.system, messages: request.messages }), signal: request.signal });
  if (!res.ok) throw new Error(`The model answered ${res.status}`);
  return { text: await res.text() };
};

export const WithAI = ({ run }: { run: Parameters<typeof RunInspector>[0]['run'] }) => (
  <>
    <WorkflowBuilder definition={definition} model={model} />
    <RunInspector run={run} definition={definition} model={model} />
  </>
);
```

Every request asks for one JSON object (`format: "json"`); return the
model's text as it is. What happens to the answer:

- **The copilot proposes; the person decides.** A draft is parsed as JSON,
  migrated and checked like a pasted import, and can only use step types
  the account may use. The panel shows what it adds, changes and removes,
  and its problems; only **Apply** changes the workflow, as one step that
  Undo takes back. The model never sets connections, secrets, host metadata
  or saved tests, and its text is shown as text.
- **Explaining a failure sends no run data.** The model gets the steps,
  the failed step's settings with everything the person typed replaced
  (`{{ }}` references stay), the error with addresses, numbers and tokens
  masked, and the shape of the data the step used. "What the model was
  sent" shows it all; `explainContext()` from
  `@kraftwizard/workflow-builder/ai` builds the same, so your server can
  check or log it.
- Nothing the model returns is run or evaluated.

Turn the copilot off with `features={{ copilot: false }}`; without `model`
neither appears. For tests, demos and playgrounds, `createFakeModel()` from
`@kraftwizard/workflow-builder/ai` answers from a script, with no network:

```tsx
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';
import { createFakeModel } from '@kraftwizard/workflow-builder/ai';

const fake = createFakeModel([{ summary: 'A welcome email for new sign-ups', workflow: { name: 'Welcome', nodes: [{ id: 'form', type: 'trigger.form', name: 'Signed up', settings: { form: 'signup' } }], edges: [] } }]);

export const Playground = () => <WorkflowBuilder definition={definition} model={fake} />;
```

To check a model's workflow on your server, as the copilot and the editor's
import do, `prepareImport` from `@kraftwizard/workflow-builder/ai` needs no
React. It migrates the JSON to the current format, leaves out the step types
the account may not use, keeps your workflow's ID, version and metadata, and
lists what makes it invalid:

```ts
import { createStepRegistry, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { prepareImport } from '@kraftwizard/workflow-builder/ai';

declare const answer: string; // the JSON to check
declare const current: WorkflowDefinition; // the workflow it would replace

const { definition, refused, issues } = prepareImport(answer, { registry: createStepRegistry(), allowed: null, current });
console.log(definition.nodes.length, refused, issues);
```

## Accounts, permissions and allowlists

Everything the runtime stores is per tenant: every call takes a `tenantId`,
and adapters never mix tenants. Take the tenant from the signed-in session,
never from the request body or the URL (webhooks are the exception: the URL
names the tenant and the signature proves the sender).

Per account, pass the editor what this person may do and which steps their
plan includes:

```tsx
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';

const starterPlan = ['Triggers', 'Logic', 'Utilities', 'email.send'];

export const StarterEditor = () => (
  <WorkflowBuilder
    definition={definition}
    allowedSteps={starterPlan} // step types or whole groups
    permissions={{ edit: true, test: true, publish: false, actOnRuns: false, viewRuns: true }}
    context={{ tenantId: 't_acme', userId: 'u_ada' }}
  />
);
```

Steps outside `allowedSteps` leave the library, paste and templates, and are
flagged where a workflow already uses them. Without `edit` the editor is
read-only. Without `viewRuns` it shows nothing about production runs (no
runs waiting on a step when publishing), and `RunList` and `RunInspector`,
given `permissions={{ viewRuns: false }}`, say the person has no access and
call none of your loaders.

`context` is who the editor works for. It reaches every loader you pass —
`connections.list`, `request` and `test`, each data source, `versions`,
`templates` as a loader, `inFlight`, and on the run screens `load`,
`subscribe` and `loadOutput` — so one set of loaders can serve every tenant
. The editor only passes it on; check it against the session on
your server as you would any request. The editor only hides what isn't allowed: **enforce the same
rules on your server**. Check permissions in every route, and give the
runtime the allowlist so a run can't start with a step the plan excludes:

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

declare function planOf(tenantId: string): { steps: string[] | null; concurrency: number };

export const tenantRuntime = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  credentials, // secrets and connections, looked up per tenant
  allowedSteps: (tenantId) => planOf(tenantId).steps, // checked on start and on activate
  tenantConcurrency: (tenantId) => planOf(tenantId).concurrency, // no tenant takes every worker
});
```

## Snippets

A snippet is a selection saved to reuse: steps with their settings, and the
connections between them. As with definitions, your app stores them; the
editor keeps none. Select steps, choose Save as snippet (in the inspector or
the command palette) and name it: `onSaveSnippet` gets a `WorkflowSnippet`,
`{ id, name, nodes, edges, schemaVersion, createdAt }`. Pass the ones to
offer back in `snippets`, and they're listed in the command palette under
Snippets:

```tsx
import { useState } from 'react';
import { WorkflowBuilder, type WorkflowSnippet } from '@kraftwizard/workflow-builder';

// Your app's storage, per account.
declare function storeSnippet(snippet: WorkflowSnippet): Promise<void>;

export function Editor({ saved }: { saved: WorkflowSnippet[] }) {
  const [snippets, setSnippets] = useState(saved);
  return (
    <WorkflowBuilder
      definition={definition}
      snippets={snippets}
      onSaveSnippet={async (snippet) => {
        await storeSnippet(snippet);
        setSnippets((s) => [...s, snippet]);
      }}
    />
  );
}
```

Inserting one works as a paste does: the steps get new IDs, `{{ }}`
references between them follow, they land in the middle of the view, and
it's one undo step. A snippet saved in an older format is migrated first,
and steps this account may not use (`allowedSteps`) are left out, with a
message. A rejected `onSaveSnippet` is reported to `onError` (area
`onSaveSnippet`) and the dialog stays open. There's no saving or inserting in
a read-only editor or with `features.copyPaste` off.

## Settings your app fills

When your app gives each workflow its own webhook address, pass
`webhookUrl({ workflowId, stepId, context })`: the webhook trigger then shows
that address read-only, with Copy, in place of its `path`.
`hiddenSettings` hides any other setting your app fills itself, by step
type; its value stays as the definition has it.

```tsx
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';

export const HostedHooks = () => (
  <WorkflowBuilder
    definition={definition}
    context={{ tenantId: 'acme' }}
    webhookUrl={({ workflowId, context }) => `https://hooks.example.com/${String(context?.tenantId)}/${workflowId}`}
    hiddenSettings={{ 'email.send': ['replyTo'] }}
  />
);
```

## Connections and data sources

Steps that use an app connection (Slack, your partner APIs) show a
connection picker. Pass a `connections` adapter: `list` the account's
connections of a type, `request` one (your OAuth flow; also called for
Reconnect), and `test` one. Or pass `onRequestConnection`, which takes over
New connection and Reconnect: it gets `{ type, stepId, reconnect, context }`,
runs your flow, and resolves with the new connection or nothing; either way
the picker lists the connections again from `list`. A connection
whose `status` is `needs_reauth` is flagged on every step that uses it, as
`connectionUses(definition)` finds them, on the canvas and in the step's name
for screen readers.

With neither `request` nor `onRequestConnection`, give the adapter `create`
and New connection opens the editor's own dialog: the auth schemes
the connection type accepts (`BUILT_IN_CONNECTIONS`, every scheme for a type
of your own) and the chosen scheme's fields (`AUTH_SCHEMES`): an API key in a
header or the query string, a bearer token, basic auth, or OAuth 2. `create`
gets `{ type, auth, label, values, reconnect }`, the secrets in `values`
for your credentials store, and resolves with the connection; the step stores
only its ID. For an OAuth 2 scheme, run the provider's sign-in with the
values.

```tsx
import { WorkflowBuilder, type NewConnection } from '@kraftwizard/workflow-builder';

declare function saveCredentials(c: NewConnection): Promise<{ id: string; label: string }>;
declare function listSaved(type: string): Promise<Array<{ id: string; label: string }>>;

export const DialogEditor = () => <WorkflowBuilder definition={definition} connections={{ list: listSaved, create: (c) => saveCredentials(c) }} />;
```

**A sign-in that leaves the page**: an OAuth redirect, or a
new tab. `request` or `onRequestConnection` gets the `stepId` and `field`
asking; keep them in the sign-in's `state`, and resolve with `'pending'`.
The field says it's waiting. When the person is back, call the handle's
`connectionReady({ stepId, field, connection })`: the step takes the
connection, as one undo step, and the pickers list again. After a full-page
redirect, load the draft you saved before leaving first, then call it.
`connection: null` ends the waiting, for a sign-in given up.

```tsx
import { useEffect, useRef } from 'react';
import { WorkflowBuilder, type WorkflowBuilderHandle } from '@kraftwizard/workflow-builder';

declare function startOAuth(o: { type: string; state: string }): void;
declare function finishedOAuth(): { state: string; connection: { id: string; label: string } } | null;

export function RedirectingEditor() {
  const ref = useRef<WorkflowBuilderHandle>(null);
  useEffect(() => {
    // Back from the provider: the state says which step asked.
    const done = finishedOAuth();
    if (done) ref.current?.connectionReady({ ...JSON.parse(done.state), connection: done.connection });
  }, []);
  return (
    <WorkflowBuilder
      ref={ref}
      definition={definition}
      connections={{ list: async () => [], request: async (type, { stepId, field }) => (startOAuth({ type, state: JSON.stringify({ stepId, field }) }), 'pending') }}
    />
  );
}
```

Fields with a `source` load their options from
`dataSources`, keyed by the source's name — `forms`, `events` (by default
the events you registered with `registry.registerEvent()`),
`workflows` (the workflows a Run workflow step can run),
`slack.channels` and the like among the built-ins, and any your own steps
use:

```tsx
import { WorkflowBuilder, type ConnectionsAdapter, type DataSource } from '@kraftwizard/workflow-builder';

declare function openOAuthPopup(type: string, reconnect?: string): Promise<{ id: string; label: string } | null>;
declare function listConnections(type: string): Promise<Array<{ id: string; label: string; status?: 'ok' | 'needs_reauth' }>>;

const connections: ConnectionsAdapter = {
  list: (type) => listConnections(type),
  request: (type, { reconnect }) => openOAuthPopup(type, reconnect),
  test: async (connection) => ({ ok: connection.status !== 'needs_reauth' }),
};

const dataSources: Record<string, DataSource> = {
  forms: async () => [{ label: 'Contact form', value: 'contact' }],
  workflows: async () => [{ label: 'Enrich a lead', value: 'wf_enrich' }],
  'slack.channels': async ({ connection }) => (connection ? [{ label: '#sales', value: 'C024BE91L' }] : []),
};

export const ConnectedEditor = () => <WorkflowBuilder definition={definition} connections={connections} dataSources={dataSources} />;

// Or your own flow for New connection and Reconnect.
export const OwnFlowEditor = () => (
  <WorkflowBuilder definition={definition} connections={{ list: listConnections }} onRequestConnection={({ type, reconnect }) => openOAuthPopup(type, reconnect)} />
);
```

A form trigger's answers are typed from the form itself when you pass
`formSchema`: given a form ID from your `forms` source, return that form's
schema (a `@kraftwizard/forms-core` `FormSchema`, or just its `fields`). The variable
picker and `{{` autocomplete then list the form's fields with their types,
and a test run without test input starts from answers generated from them
. Return nothing for a form you haven't loaded, and pass a new
function once you have:

```tsx
import type { FormSchema } from '@kraftwizard/forms-core';
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';

declare const forms: Map<string, FormSchema>;

export const FormAwareEditor = () => <WorkflowBuilder definition={definition} formSchema={(id) => forms.get(id)} />;
```

The editor stores only connection IDs in the definition, never tokens. At
run time the runtime asks your `credentials` adapter for the connection,
for that run's tenant only. Pass `env` and `secrets` to list your constants
and secret names in the variable picker; secret values never reach the
editor.

## Theming

`theme` is `inherit` (follow the page, the default), `light` or `dark`.
`inherit` takes the background behind the editor — or, on a page without
one, its `color-scheme` — and follows a class or attribute change on
`<html>` or `<body>`, so the editor matches a host with its own dark mode;
`accent` takes any CSS colour. For more, set the `--kw-*` custom properties
on `.kw-root` — every colour, radius and font in the components comes from
one:

```css
.kw-root {
  --kw-font-ui: 'Inter', system-ui, sans-serif;
  --kw-accent: #2563eb;
  --kw-surface: #ffffff;
  --kw-bg: #f8fafc;
  --kw-border: #e2e8f0;
  --kw-text: #0f172a;
  --kw-r-md: 6px;
}
.kw-root[data-kw-theme='dark'] {
  --kw-surface: #0f172a;
  --kw-bg: #020617;
}
```

The dark values apply under `data-kw-theme='dark'`, which the editor sets
for a dark host page with `inherit`; the run list and inspector still use
`prefers-color-scheme: dark` unless `theme="light"`. The tokens include
`--kw-bg`, `--kw-surface`, `--kw-surface-2`, `--kw-sunken`, `--kw-border`,
`--kw-text`, `--kw-text-2`, `--kw-text-3`, `--kw-accent`, `--kw-success`,
`--kw-warning`, `--kw-danger`, `--kw-info`, `--kw-font-ui`, `--kw-font-mono`
and the radii `--kw-r-xs` to `--kw-r-xl`; `src/styles/tokens.css` lists them
all. The run list and inspector take the same `theme` and `accent`.

## Language

English and Spanish load with the editor and are supported. French,
German, Brazilian Portuguese, Arabic and Hebrew are **draft packs**:
machine-translated, not yet reviewed by native speakers, and not yet
supported. Import the one you need and pass it as `messages` with its
`locale`. Each pack covers every string of the editor,
the run screens and the ops screens, including the built-in steps' names,
setting labels, help and options, so a host loads only its own language.

```tsx
import { WorkflowBuilder, RunList } from '@kraftwizard/workflow-builder';
import fr from '@kraftwizard/workflow-builder/locales/fr';

export const French = () => (
  <>
    <WorkflowBuilder definition={definition} locale="fr" messages={fr} />
    <RunList load={(q) => api.runs(q)} locale="fr" messages={fr} />
  </>
);
```

`messages` also replaces any single string, including the terms the
interface is built on. Spread a pack first to override some of it:

```tsx
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';
import de from '@kraftwizard/workflow-builder/locales/de';

const terms = { 'term.workflow': 'automation', 'term.workflows': 'automations' };

export const English = () => <WorkflowBuilder definition={definition} messages={terms} />;
export const German = () => <WorkflowBuilder definition={definition} locale="de" messages={{ ...de, 'term.workflow': 'Automatisierung' }} />;
```

Your own steps translate the same way: `step.<type>` and `step.<type>.d` for
a step's name and description, `field.<type>.<setting>` for a setting's
label, `field.<type>.<setting>.help` for its help, and
`field.<type>.<setting>.opt.<value>` for an option.

Run and step errors show by their code: `err.<code>`, such as
`err.limit.loopItems`, or `err.<prefix>.*` for a code made at run time, such
as `http.404` (`{code}` is the `404`). The strings use the details the
message gives, such as the item count; where the message says more, it stays
beside the translation, and on hover as written. A code with no string shows
its message. Your own steps' codes translate the same way, and the strings
load with the first run screen, apart from the packs:

```tsx
import { RunList } from '@kraftwizard/workflow-builder';

export const OwnCodes = () => <RunList load={(q) => api.runs(q)} messages={{ 'err.orbit.quota': 'Orbit says this account is out of tickets' }} />;
```

Plurals follow each language's rules (Arabic has six forms, Hebrew three), so
a pack's plural strings are `key.one`, `key.two`, `key.few` and so on as the
language needs; a form a pack leaves out falls back to `key.other`.

**Status of the draft packs:** each is tested for every key, placeholder
and plural form, but none has been reviewed by a native speaker, so the
wording may be wrong. Don't ship one to your users until it has been
reviewed; we'll mark each pack supported once its review is done.

### Right to left

With `locale="ar"` or `locale="he"` the editor, run screens and ops screens
lay out right to left: panels, toolbars, menus, tabs, text and arrow keys
mirror. The canvas keeps its geometry, so a saved layout looks the same in
every language and to every co-editor; the text in its steps and its
controls (minimap, attribution) mirror. Pass `dir` to choose the direction
yourself; the components always set `dir` and `lang` on their root, so an
English editor on a right-to-left page stays left to right.

Dates and times follow the locale and show in the viewer's time zone, with
UTC on hover. Validation issues carry a stable `code`, so you can translate your own
messages for them.

## Keyboard and accessibility

Steps work without a pointer: Tab to a step and press Enter or Space to
select it, the arrow keys to move it (saved as one undo step), Delete to
remove it and Enter to add a step after it; connections select and delete the
same way. Shortcuts apply while focus is inside the editor (⌘ on macOS, Ctrl
elsewhere):

| Keys | Does |
|---|---|
| `?` | Lists the shortcuts |
| ⌘/Ctrl `K` or `/` | Opens the command palette: find a step by name, type or ID and jump to it, run a command, open a panel, add a step or insert a snippet |
| `Enter` | Adds a step after the selected one |
| ⌘/Ctrl `Enter` | Test run |
| ⌘/Ctrl `S` | Save (with `chrome="full"`) |
| ⌘/Ctrl `Z`, ⌘/Ctrl `Shift Z` or `Y` | Undo, redo |
| ⌘/Ctrl `C`, `X`, `V`, `D`, `A` | Copy, cut, paste, duplicate, select all |
| `Delete` / `Backspace` | Delete the selection |
| `Shift 1` | Fit the workflow to the view |
| `+`, `-`, `0` | Zoom in, zoom out, back to 100% (with ⌘/Ctrl they stay the browser's page zoom) |
| `Escape` | Close the open dialog or panel, then clear the selection |

The editor leaves the host's keys alone where it can: an `Escape` it used
doesn't reach your page (so a dialog around the editor stays open), one it
didn't does; ⌘/Ctrl `C` and `A` are the browser's while text is selected or
a field has focus; and every shortcut respects `features` and
`allowedSteps`, as the buttons do. Copied steps go to the system clipboard,
typed (`application/x-kraftwizard-steps+json`, and as text), so they paste
in another tab or another app with the editor; pasted steps go through the
same checks as an imported workflow. Without the system clipboard, the copy
in the page is used.

Every drag has an alternative: a step in the library is added with
a click or, from its search, the arrow keys and Enter; "+" on a connection
inserts a step; Connect to… joins two steps; Move on a step's or a note's
toolbar, then one click on the canvas, puts it there (the arrow keys move a
selected step too); and a value dragged from the
variable picker onto a setting can be inserted with Insert variable instead
(click a value, or Tab to it and press Enter; it goes in at the caret of the
setting used last). The command palette offers only what the person may do
there: `features`, `allowedSteps`, read-only and `permissions` decide, as
they do for the toolbar. The Outline lists the steps in
run order, and steps, connections and run progress have accessible names and
announcements in the editor's language. Every control shows a focus ring,
and `prefers-reduced-motion` turns animations off. What doesn't yet meet
WCAG 2.2 AA is listed in our [draft accessibility
self-assessment](accessibility.md).

Leave `wheel="page"` (the default) in a scrolling page so the wheel scrolls
the page and ⌘/Ctrl + wheel zooms; use `wheel="pan"` for a full-screen
editor.

## When part of the editor fails

A step on the canvas, the inspector, a panel or a dialog that throws while it
draws — say, a custom step whose manifest the editor can't read — shows
“This part of the editor hit an error” and a Retry button in its place. The
rest of the editor keeps working. A panel or dialog whose code fails to load
is tried once more, then shows the same message, and Retry loads it again.
`createStepRegistry` gives a setting without `props` empty ones, and throws
for a manifest with no `type` or with `settings` that isn't a list.

Each failure goes to `onError` with its `area` — `node`, `inspector`,
`panel` or `chunk` — and `id`, the step, panel or dialog. The same callback
gets a host callback or rule that threw, with that callback's name as the
`area`. Without `onError`, failures go to `console.error`. The two strings
are `err.part` and `err.retry`, and every language pack has them:

```tsx
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';

declare function logError(error: unknown, context: { area: string; id?: string }): void;

export const Editor = () => (
  <WorkflowBuilder
    definition={definition}
    onError={({ area, error, id }) => logError(error, { area, id })}
    messages={{ 'err.part': 'Something went wrong here.', 'err.retry': 'Try again' }}
  />
);
```

## Licence key

`licenseKey` takes a KraftWizard **Workflow** or **Suite** key; a
Forms-only key doesn't unlock the workflow builder. The key is checked in
the browser with no network request and covers the domains it lists.

Without a valid key the editor, run list and inspector still work fully and
show a small "Unlicensed · evaluation" badge — but never on `localhost`,
`127.0.0.1` (or any loopback address), `[::1]` or `*.localhost`, so local
development needs no key. A `.local` name is another machine on the network
and needs one, as does `0.0.0.0`.

A key lists its domains, each exactly: there is no wildcard. A key for
`acme.com` covers `acme.com`, and covers `app.acme.com` only when it was
issued with subdomains. Preview deployments are covered when the key lists
their project: `acme.vercel.app` covers `acme-git-main-team.vercel.app`,
`acme.netlify.app` covers `deploy-preview-42--acme.netlify.app`, and
`acme.pages.dev` covers `abc123.acme.pages.dev`. Previews don't count against
the domain allowance. A SaaS or OEM key can allow tenants' own custom
domains, and a key can allow pages opened from a `file://` URL and Electron
apps; those then show no badge either.

A licence covers, for good, the versions released while its updates last.
A version released after the key's updates ended stays licensed, with no
badge and no KraftWizard marks: the browser console says once that the
licence covers versions released until that date, and renewing covers the
new version. `verifyLicense(key, host, 'workflow')` checks a key yourself;
`host` is a hostname, or `{ hostname, protocol, electron }`, and a licensed
result may carry `warning: 'updates_lapsed'`. A
missing or bad key never breaks your build or your page. Keep the key in a
public environment variable (`VITE_KW_LICENSE_KEY`,
`NEXT_PUBLIC_KW_LICENSE_KEY`): it is not a secret. A licensed editor shows
no KraftWizard marks; React Flow's small attribution stays.

## Strict Content Security Policy

Nothing in a workflow becomes code: the editor, the runtime and the
expression language never use `eval` or `new Function`. The editor works
under a policy without `'unsafe-eval'`; it needs inline style attributes
(React sets positions with them) and `data:` images:

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'
```

## Webhooks and other triggers

Publishing a workflow that starts on a webhook turns its route on. Route the
requests to `createWebhookHandler` with the raw body — the signature is over
those bytes — and the tenant and workflow from the URL:

```ts
import { createWebhookHandler } from '@kraftwizard/workflow-core';

const handle = createWebhookHandler({ runtime, storage, credentials });

// app/api/hooks/[tenantId]/[workflowId]/route.ts
export async function POST(request: Request, context: { params: Promise<{ tenantId: string; workflowId: string }> }) {
  const { tenantId, workflowId } = await context.params;
  const res = await handle({ tenantId, workflowId, method: request.method, headers: request.headers, body: await request.text() });
  return Response.json(res.body, { status: res.status }); // 202 with the run ID; 200 for a repeated delivery
}
```

The secret is your credentials adapter's `webhook:<workflowId>` (and
`webhook:<workflowId>:previous` while rotating). Schedules fire from the
worker loop; app events start runs with `runtime.emit(type, payload, { tenantId })`.

## Outbound calls and the request guard

Steps call URLs that people type or that connections hold, so every outbound
call — the HTTP, Slack, AI and Call MCP tool steps, `httpPartner`, the log
sinks and `vaultSecrets` — goes through the request guard. It refuses
private, loopback, link-local, cloud-metadata, NAT64, 6to4 and site-local
addresses, `localhost` and `*.internal` (trailing dot or not) and
wildcard-DNS names like `*.nip.io`, on the first request and on every
redirect.

By default nothing more is needed: the runtime resolves each name itself and
connects only to an address it checked, so a name that resolves to a public
address once and a private one the next time (DNS rebinding) is refused when
it connects. Let your own services through with `allowHost`:

```ts
import { builtInHandlers } from '@kraftwizard/workflow-core/steps';
import { vaultSecrets } from '@kraftwizard/workflow-core/ops';

declare function vaultToken(): Promise<string>;

const handlers = builtInHandlers({ mail, allowHost: (host) => host === 'billing.internal' });
const secret = vaultSecrets({ address: 'http://vault.internal:8200', token: vaultToken, path: (tenant, name) => `tenants/${tenant}/${name}`, allowHost: (host) => host === 'vault.internal' });
```

`resolveHost` replaces Node's resolver. If you pass your own `fetch`, the
guard still checks each URL (and what `resolveHost` returns) before the call,
but pinning the connection is then yours — send it through an egress proxy
that refuses private ranges. A redirect to another origin keeps only
`accept`, `accept-language`, `user-agent` and, when the body goes too,
`content-type`; credentials never follow it. Responses are read up to the
tenant's `httpResponseBytes` limit and fail with `limit.response` past it.
