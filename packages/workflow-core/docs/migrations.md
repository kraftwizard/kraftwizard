# Migrations

A workflow saved today must still load and run after you upgrade. Two things
carry it forward: the **format version** of the whole definition
(`schemaVersion`), and the **version of each step's settings** (`typeVersion`).
`migrate()` upgrades both. This page explains how, lists every migration so
far, and gives the template each future migration guide follows.

The Postgres tables have their own, separate version; see
[Postgres](postgres.md#setup).

## How `migrate()` works

```ts
import { migrate, FormatVersionError } from '@kraftwizard/workflow-core';

try {
  const { definition, changes, fromVersion } = migrate(stored);
  if (changes.length) console.log(`Upgraded from format ${fromVersion}:`, changes);
  console.log(definition.schemaVersion); // 1
} catch (err) {
  if (err instanceof FormatVersionError) console.error(err.message); // saved by a newer release: upgrade the package
  else throw err;
}
```

- **Pure.** The input is never changed; you get a new definition.
- **Idempotent.** Migrating its output changes nothing, so it's safe to run on
  every load.
- **Everything carried.** Keys it doesn't know — your `meta`, fields from a
  newer release — are kept.
- **Format, then steps.** It runs the format migrations from the definition's
  `schemaVersion` up to the package's (`SCHEMA_VERSION`, now 1), then each
  step's settings migration from its `typeVersion` up to its manifest's
  `version`.
- **`changes`** says what changed, in words for the workflow's owner — show it
  when they open an upgraded workflow.
- **Newer than known.** A `schemaVersion` above the package's throws
  `FormatVersionError` (code `format.version`); `validate()` reports the same
  code instead of throwing. A runtime never runs a definition it doesn't
  understand.

The editor and the runtime both migrate everything they load, and `validate()`
migrates before it checks. You don't have to save the upgraded definition, but
saving it means the next load does nothing. A run records the
`schemaVersion` it ran on and the hash of the migrated definition.

Pass your registry when your workflows use your own steps, so their migrations
run too: `migrate(stored, registry)`.

## Format 0 → 1

Format 0 is the prototype's shape, before definitions carried a
`schemaVersion`. A definition without one is format 0. Migrating it:

| Change | Format 0 | Format 1 |
|---|---|---|
| Version | No `schemaVersion` | `"schemaVersion": 1` |
| Connection IDs | Connections had none, or duplicates | Each gets a unique ID (`e1`, `e2`…, skipping IDs in use) |
| Ports of approvals, waits and loops | One output | A connection without a `port`, from a step that has no `out` output, leaves from the step's first output: `approved` (Request approval), `received` (Wait for event), `each` (For each) — and `true` (If / else), `case0` (Switch). Reported in `changes`. |
| Setting values that were display text | `"HMAC signature"`, `"Header token"`, `"None"` (webhook auth); `"success"` (End status); `"with the branch that arrives"` (Merge mode); `"one sentence"`, `"short paragraph"`, `"bullet points"` (Summarize length); `"sentiment"` (Classify output) | `hmac`, `token`, `none`; `succeeded`; `first`; `sentence`, `paragraph`, `bullets`; `label` |
| HTTP auth types `bearer`, `apiKey`, `basic` | A setting | `none`. `changes` says “authentication set to none — add the key as a connection or a header”: migration can't create a connection, so the owner adds one. |
| Run timeout | `settings.runTimeout: "15 minutes"` (minutes or hours) | `settings.limits.activeSeconds: 900`. Text in another form is dropped, with a change line saying the default applies. |
| Error path | `settings.errorPath` as text | Removed, and reported in `changes`: choose a workflow for `errorPath.workflowId`. |
| Missing parts | No `nodes`, `edges`, `name` or `id` | Empty lists, `"Untitled workflow"`, `"wf_untitled"` |

Every migrated definition gets the change `Updated to format version 1` first.
The inputs in [`spec/fixtures/format-0/`](../spec/fixtures/format-0/) are
migrated and validated in CI.

What you do: nothing, unless your stored workflows use HTTP `bearer`, `apiKey`
or `basic` auth, or a text error path. Those runs lose that behaviour until
the owner sets a connection or chooses an error-path workflow; show them
`changes`.

## Step versions

Each manifest has a `version`; each step in a definition records the
`typeVersion` its settings were written for (missing means 1). When you change
a step's settings in a way old definitions don't fit, bump `version` and give
the manifest a `migrate` hook:

```ts
import { createStepRegistry, migrate, validate, type StepManifest } from '@kraftwizard/workflow-core';

// Version 1 had `amount`, in euros, as text. Version 2 has `amountCents`, a whole number.
export const createInvoice: StepManifest = {
  type: 'billing.createInvoice',
  version: 2,
  label: 'Create invoice',
  group: 'Actions',
  icon: 'file',
  description: 'Creates a draft invoice in Billing.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    { id: 'customer', name: 'customer', type: 'text', props: { label: 'Customer ID', required: true } },
    { id: 'amountCents', name: 'amountCents', type: 'number', props: { label: 'Amount (cents)', required: true, min: 1 } },
  ],
  output: { type: 'object', properties: { invoiceId: { type: 'string' } } },
  migrate(settings, fromVersion) {
    let s = { ...settings };
    if (fromVersion < 2) {
      const { amount, ...rest } = s;
      s = { ...rest, amountCents: typeof amount === 'string' && amount.includes('{{') ? amount : Math.round(Number(amount) * 100) };
    }
    return s;
  },
};

const registry = createStepRegistry([createInvoice]);
const { definition, changes } = migrate(stored, registry);
// changes: ['invoice: settings updated for version 2 of “Create invoice”']
console.log(definition, changes, validate(definition, { registry }).ok);
```

Rules for a `migrate` hook:

- It gets the settings and the version they were written for, and returns
  settings for the manifest's current `version`. Chain the steps
  (`if (fromVersion < 2) …; if (fromVersion < 3) …`), so a version-1 step
  reaches version 3 in one call.
- Keep it pure, and keep keys you don't change: `{ ...settings }`.
- Templates (`{{ }}`) can't be converted until run time; keep them as they are,
  as above.
- `migrate()` then sets the step's `typeVersion` to the manifest's `version`. A manifest whose `version` goes up without a `migrate` hook leaves old steps' settings and `typeVersion` as they were.

A step whose `typeVersion` is newer than the registry's manifest — saved by a
newer release of your app — is a validation error, `step.version`, and won't
run.

Every built-in step is at version 1. When one changes, its migration ships in
the package and gets a guide below.

## Migration guides

Every format migration and every breaking change to the API gets a guide here,
and a line in the changelog pointing to it. Each follows this template.

```text
## <From> → <to>: <one-line summary>

Released in: @kraftwizard/workflow-core <version> (and workflow-builder <version>)
Applies to: definitions with schemaVersion <n> | steps <type> before version <n> | code calling <API>

### What changed
One paragraph: what is different and why.

### What migrate() does
A table of each change: before, after. Say which changes appear in `changes`.

### What you do
- Nothing, if …
- Otherwise: the steps, with code before and after.

### What can't be migrated
Anything a person must decide, and how they'll know (the `changes` text, a
validation code).

### Checking it
The fixtures added under spec/fixtures/, and how to test your own stored
definitions: run migrate() and validate() over them before deploying.
```

### Checking your stored workflows before an upgrade

```ts
import { migrate, validate } from '@kraftwizard/workflow-core';

// Run over every stored definition with the new version installed, before you deploy it.
declare const storedDefinitions: Array<{ tenantId: string; definition: unknown }>;

for (const { tenantId, definition } of storedDefinitions) {
  const { definition: upgraded, changes } = migrate(definition);
  const errors = validate(upgraded).issues.filter((i) => i.level === 'error');
  if (changes.length || errors.length) console.log(tenantId, upgraded.id, changes, errors);
}
```
