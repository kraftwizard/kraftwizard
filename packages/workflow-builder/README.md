# @kraftwizard/workflow-builder

The KraftWizard workflow builder: an embeddable React editor your users build
workflows in, plus a run list and run inspector for what those workflows did.
It edits definitions in the [`@kraftwizard/workflow-core`](../workflow-core)
format and runs dry tests in the browser with the same runtime you run in
production. **Commercial** — see [LICENSE.md](LICENSE.md).

```bash
npm install @kraftwizard/workflow-builder @kraftwizard/workflow-core @kraftwizard/forms-core
```

> **Status: preview.** React 18 or 19. The canvas is built on
> [React Flow](https://reactflow.dev), whose attribution stays visible.

## Embed the editor

```tsx
import { useRef } from 'react';
import { WorkflowBuilder, type WorkflowBuilderHandle } from '@kraftwizard/workflow-builder';
import '@kraftwizard/workflow-builder/styles.css';

export function AutomationEditor() {
  const editor = useRef<WorkflowBuilderHandle>(null);
  return (
    <WorkflowBuilder
      ref={editor}
      licenseKey={licenseKey}
      definition={definition}
      chrome="full"
      height="100%"
      revision={3}
      sampleInput={{ name: 'Ada Lovelace', email: 'ada@example.com', company: 'Acme' }}
      onSave={async (def, { baseRevision, force }) => api.saveDraft(def, baseRevision, force)}
      onPublish={async (def, { note }) => api.publish(def, note)}
      onTestRun={async (request, { onEvent }) => api.testRun({ ...request, onEvent })}
    />
  );
}
```

The editor stores nothing: you own saving, publishing, versions and
production runs. `definition` is read on mount; replace it later with
`editor.current.setDefinition(next)`.

## What your users get

- A step library built from the step registry, with your own steps beside the
  built-ins and a per-account allowlist (`allowedSteps`).
- A canvas with one connection per output, "+" to insert a step into a
  connection, Connect to… without dragging, For each frames, tidy layout,
  copy and paste between workflows (references rewritten), undo and redo.
- Step settings drawn by the KraftWizard forms renderer, with `{{ }}`
  autocomplete, a variable picker and live previews of mapped values.
- A problems list joining the editor's checks and your own (`validate`), with
  Show jumping to the field; publishing is blocked while there are errors.
- Step options: retries and backoff, a timeout, stop or continue on error,
  turning a step off, and notes.
- Dry test runs in the browser (outside steps return sample output), live
  test runs through your backend (`onTestRun`), pinned outputs and chosen
  outcomes for approvals and waits.
- Save with conflict handling, publish with a note, versions with view,
  restore, make active and roll back (`versions`, `onActivateVersion`).
- A command palette (⌘/Ctrl K or `/`) that finds steps by name, type or ID
  and jumps to them, runs editor commands, opens panels, adds steps and
  inserts saved snippets (`snippets`, `onSaveSnippet`).
- Values dragged from the variable picker onto a setting, and `code`
  settings coloured as JavaScript or JSON, `{{ }}` included.
- A step whose type isn't in the registry drawn as "Unknown step", with its
  connections, instead of breaking the canvas.
- Keyboard access throughout, screen-reader announcements, English and
  Spanish, light and dark, and every string replaceable (`messages`).

## Options

Everything is optional; leave an option out and that part of the editor isn't there.

| Prop | What it does |
|---|---|
| `licenseKey` | A KraftWizard Workflow or Suite key. Without one, the editor shows an evaluation badge off `localhost`. A Forms-only key doesn't unlock it. |
| `chrome` | `full` adds Save and Publish; `embedded` (default) leaves them to you. |
| `height`, `theme`, `accent`, `wheel`, `className` | Size, `inherit` (follow the host page) / `light` / `dark`, accent colour, and whether the wheel scrolls the page or pans. |
| `registry` | Step manifests, built-in and your own (`createStepRegistry([...])`). |
| `allowedSteps` | Step types or groups this account may use. Others leave the library, paste and templates, and are flagged where already used. |
| `permissions` | `{ edit, test, publish, actOnRuns, viewRuns }`, all `true` by default. No `edit` means read-only; no `viewRuns` hides production runs, such as those waiting on a step when publishing. Enforce the same rules on your server. |
| `readOnly`, `features`, `toolbar` | View only; switch off features (`versions`, `templates`, `importExport`, `copyPaste`…); hide toolbar items or add your own buttons. |
| `locale`, `messages` | `en` and `es`, which load with the editor; `fr`, `de`, `pt-BR`, `ar` and `he`, draft packs you import from `@kraftwizard/workflow-builder/locales/<code>` and pass as `messages`. Any string replaced too — e.g. `{ 'term.workflow': 'automation' }`; a key that isn't the editor's is a type error. Run errors show by their code, `err.<code>`, in every language. |
| `sampleInput`, `onSampleInputChange` | Test input for dry runs, and when the person edits it: as JSON, or in a Manual start's input form when it has one. |
| `handlers`, `samples` | Dry runs: handlers for your own steps and sample outputs by step type. |
| `onTestRun` | Turns on live test runs, run by your backend in test mode. |
| `onSave`, `revision`, `onDirtyChange` | Saving drafts; reject with `{ conflict: true, theirs, revision, by, at }` when someone else saved first. |
| `saveTimeout`, `onSaveError` | How long to wait for `onSave` (30 000 ms; `0` for ever), and a save that failed or timed out (`(error, { definition, timedOut })`). The editor says the changes aren't saved, with Retry, until a save goes through. |
| `onPublish`, `versions`, `onRestoreVersion`, `onActivateVersion`, `onDeactivateVersion` | Publishing and the Versions panel. |
| `templates` | Definitions offered in the Templates panel, or a loader for them, called when the panel opens. |
| `snippets`, `onSaveSnippet` | Saved steps to reuse: `onSaveSnippet(snippet)` gets a selection to store (Save as snippet), and the ones in `snippets` are inserted from the command palette with new IDs. Leave `onSaveSnippet` out and there's no saving. |
| `dataSources`, `connections`, `onRequestConnection` | Options for fields with a `source`, and connection pickers with New connection, Reconnect and Test. `onRequestConnection({ type, stepId, field, reconnect })` runs your own flow for New connection and Reconnect; the list loads again when it settles, and the step stores only the connection's ID. For a sign-in that leaves the page, resolve with `'pending'` and call the handle's `connectionReady({ stepId, field, connection })` when it's done. A connection whose `status` is `needs_reauth` is flagged on every step that uses it. Without your own flow, `connections.create(newConnection)` gets what the editor's New connection dialog asks for, drawn from the connection type's auth schemes. |
| `webhookUrl`, `hiddenSettings` | Settings your app fills: the address of each webhook trigger, shown read-only with Copy in place of its `path`, and settings to hide by step type, such as `{ 'trigger.webhook': ['path'] }`. |
| `context` | Who the editor works for, such as `{ tenantId, userId }`: passed to every loader (connections, data sources, versions, templates, `inFlight`). |
| `env`, `secrets`, `sensitive` | Constants and secret names for the variable picker (secret values are never shown), and data paths masked in the editor. |
| `workflowFields`, `validate` | Your own workflow settings (saved under `settings.host`) and your own rules. |
| `onChange`, `changeDebounce` | `(definition, { source })` on every change, `source` being `user`, `load` or `remote`; with `changeDebounce` (ms), once the edits stop. |
| `onBeforeDelete` | `({ steps, edges })` before anything is deleted, from any key, button or the handle; `false`, or a promise of `false`, keeps it. |
| `onSelect`, `onValidate`, `onOpenDocs`, `onEvent` | Callbacks: `onSelect` gets `null` when nothing is selected any more. A callback that throws is reported to `onError` and never breaks the editor. |
| `onError` | `({ area, error, id })`: a host callback that threw, or a step (`node`), the `inspector`, a `panel` or a lazy `chunk` that failed. That part shows “This part of the editor hit an error” and Retry (`err.part`, `err.retry` in `messages`); the rest keeps working. |

The handle (`ref`) has `getDefinition`, `setDefinition`, `applyDefinition`, `testRun`, `fit`,
`validate`, `select`, `focus`, `isDirty`, `markSaved`, `setRevision`, `save`,
`publish`, `setTestInput`, `reloadVersions`, `undo`, `redo`, `canUndo`,
`canRedo`, `getSelection`, `getViewport`, `setViewport`, `addStep`,
`updateStep` and `removeStep`.

## Your own steps

Register a manifest and pass the registry; give the runtime the handler on
your server, and the editor a sample for dry runs:

```tsx
import { createStepRegistry, type StepManifest } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';

const createInvoice: StepManifest = {
  type: 'billing.createInvoice',
  version: 1,
  label: 'Create invoice',
  group: 'Actions',
  icon: 'file',
  description: 'Creates a draft invoice in Billing.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [{ id: 'customer', name: 'customer', type: 'text', props: { label: 'Customer ID', required: true }, template: true }],
  output: { type: 'object', properties: { invoiceId: { type: 'string' } } },
};
const registry = createStepRegistry([createInvoice]);

export const Editor = () => (
  <WorkflowBuilder registry={registry} definition={definition} samples={{ 'billing.createInvoice': () => ({ invoiceId: 'inv_123' }) }} />
);
```

## Run history

`<RunList>` and `<RunInspector>` show what your users' workflows did. You
load the runs; the list filters, pages and updates live, and the inspector
draws a run on its own version's canvas — the path taken, each step's status,
attempts, input and output (with `sensitive` paths masked) and a timeline.

```tsx
import { useState } from 'react';
import { RunInspector, RunList } from '@kraftwizard/workflow-builder';
import type { RunRecord } from '@kraftwizard/workflow-core';

export function RunHistory() {
  const [open, setOpen] = useState<RunRecord | null>(null);
  return (
    <>
      <RunList load={(query) => api.runs(query)} selectedId={open?.id} onOpen={setOpen} />
      <RunInspector
        run={open}
        definition={definition}
        licenseKey={licenseKey}
        sensitive={['form.phone']}
        permissions={{ actOnRuns: true }}
        onRetry={(run) => api.testRun({ retry: run.id })}
        onUseInput={(input) => console.log('test with', input)}
      />
    </>
  );
}
```

Run actions (Retry, Cancel, Pause, Resume, Approve and Reject) appear only
with `permissions.actOnRuns`, the matching callback, and a run status that
allows them. `subscribe` on either keeps them live. An output too large to
keep with the run loads on demand through `loadOutput({ runId, stepId, ref })`.
Without `permissions.viewRuns` (on `RunList` too), both say the person has no
access and call none of your loaders. `context`, such as `{ tenantId, userId }`,
reaches `load`, `subscribe` and `loadOutput`. Runs your pause switch holds
(`run.held`) show as Held, apart from runs someone paused; for runs
from an older runtime, return their IDs as `held` with a page.

## Styles

`@kraftwizard/workflow-builder/styles.css` holds everything — React Flow's
base styles and the forms components' field styles included — and every rule is scoped to the editor's root
(`.kw-root`), so nothing leaks into your app. Theme it with the `--kw-*`
custom properties on `.kw-root`, or with `theme` and `accent`.

## Licence

Free to evaluate without a key, with a badge off `localhost`. A licence key
covers the domains it lists, each exactly (their subdomains only when the key
says so), and the preview projects it lists. A version released after the
key's updates ended stays licensed, with a console note to renew. See
[docs/embedding.md](docs/embedding.md#licence-key) and [LICENSE.md](LICENSE.md).
