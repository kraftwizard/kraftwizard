# @kraftwizard/forms-core

Schema types, form store, renderer and engines for [KraftWizard Forms](https://forms.kraftwizard.com).

This package holds everything that is not a component and not the designer: the
JSON schema contract, a Zustand-backed form store, the single field renderer,
and the conditional-logic, validation, actions and i18n engines.

MIT licensed.

```bash
npm install @kraftwizard/forms-core @kraftwizard/forms-components
```

## Rendering a form

`@kraftwizard/forms-core` ships no components. Register a component set first — normally
`@kraftwizard/forms-components`.

```tsx
import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';

registerAllComponents();

const schema = {
  id: 'contact',
  version: '1.0.0',
  fields: [
    { id: 'f1', name: 'email', type: 'email', props: { label: 'Email', required: true } },
    { id: 'f2', name: 'message', type: 'textarea', props: { label: 'Message' } },
  ],
};

export function Contact() {
  return <KraftForm schema={schema} handlers={{ onSubmit: (values) => console.log(values) }} />;
}
```

`onSubmit` receives `{ email: '…', message: '…' }` — keyed by each field's
`name`, not by its `id`.

Keep the schema object stable: at module scope as here, in state, or in
`useMemo`. A schema written inline in the JSX is a new object on every render
of its parent. The form keeps what the user typed, since it compares the
schema's content, but it reads the whole schema to do so and hands every
field a new context, so each render of the parent renders every field again:
the cost grows with the form.

A schema with no submit button and no wizard gets a Submit button after its
fields, labelled in the form's locale. `submitLabel="Send"` relabels it, and
`submitLabel={false}` leaves it out. A custom field type that submits the
form declares `submitsForm(props)` in its descriptor, so none is added beside
it.

Other handlers: `onChange(values)` after every change, `onError(errors)` when a
submit fails validation or `onSubmit` throws (as `{ _form: message }`), and
`onRenderError(error, field)` when a field throws while rendering. Such a
field is replaced by a short notice and the rest of the form keeps working;
`field` is missing when the whole form could not render. Send these to your
error tracker.

### Following a respondent

For funnels and drop-off, a form tells its host how a respondent moves
through it. Each handler is optional, and none fires for what code does —
loading a record, computing a value, setting a wizard's step:

- `onStepChange(from, to)` when they move between a wizard's steps (Next,
  Previous, a step's tab, or back to the step holding an error after a failed
  submit). Each step is `{ wizard, index, id, label }`.
- `onFieldFocus(key)` and `onFieldBlur(key)` when focus enters and leaves a
  field, by the key its value is kept under (`lines.0.sku` in a repeater
  row). Moving between a group's options or into a field's list stays in the
  field.
- `onPartial({ values, currentStep, furthestStep })` for keeping unfinished
  responses, on a form whose `settings.partialSubmissions` is on: a short
  while after they last change a value or move a step (`partialDebounceMs`,
  two seconds by default), and at once when the page is hidden or the form
  goes away, until the form is submitted. The values are what a submit
  would send — hidden fields only with `settings.submitHiddenFields` — and
  never a field marked `sensitive: true` or of a sensitive type (password,
  signature), at any depth — the rule `stripSensitiveValues` applies on a
  server. Tell respondents their answers are kept as they go.

```tsx
<KraftForm
  schema={schema}
  partialDebounceMs={3000}
  handlers={{
    onStepChange: (from, to) => console.info('step', from.id, '→', to.id),
    onFieldFocus: (key) => console.info('field', key),
    onPartial: (partial) => fetch('/api/partials', { method: 'PUT', body: JSON.stringify(partial) }),
  }}
/>
```

A custom field type takes part in `onFieldFocus` by putting
`data-kwf-field={getFieldKey(field)}` on its root element, as the built-in
ones do; a custom wizard reports moves with `useKraftFormContext().reportStepChange`.

### Editing a record

Pass the record as `initialValues`. If it arrives after the form is shown,
it is loaded as long as the user has not started editing. To drive the form
from outside, take a handle with `formRef`:

```tsx
import { useRef } from 'react';
import { KraftForm, type FormHandle } from '@kraftwizard/forms-core';

export function EditCustomer({ customer }: { customer?: Record<string, unknown> }) {
  const form = useRef<FormHandle>(null);
  return (
    <>
      <KraftForm schema={schema} initialValues={customer} formRef={form} onSubmit={save} />
      <button onClick={() => form.current?.reset(customer)}>Discard changes</button>
    </>
  );
}
```

The handle has `getValues()`, `setValues(values)`, `reset(values?)`,
`validate()`, `submit()` and `setErrors(errors)`. `reset(values)` loads
`values` and makes them what a later `reset()` returns to.

### Errors from your server

Show what the server rejected with `setErrors` — on the `formRef` handle,
from `useKraftForm()` inside the form, or from an action — keyed by field
name (`lines.0.sku` inside a repeater). Such an error shows at once, stays on
its field until the user changes that field, and until then blocks submit
(unless the field is hidden or disabled). An `undefined` message clears one.
In a repeater, editing one row's field clears only that field's error; the
other rows keep theirs.

```tsx
import { useRef } from 'react';
import { KraftForm, type FormHandle } from '@kraftwizard/forms-core';

export function SignUp() {
  const form = useRef<FormHandle>(null);
  const send = async (values: Record<string, unknown>) => {
    const response = await fetch('/api/sign-up', { method: 'POST', body: JSON.stringify(values) });
    if (response.status === 422) form.current?.setErrors((await response.json()).errors);
  };
  return <KraftForm schema={schema} formRef={form} onSubmit={send} />;
}
```

### Content beside the fields

`beforeFields` and `afterFields` render inside the form and its provider —
before the fields, and after them, ahead of the Submit button — so hooks
such as `useKraftForm()` work there and a button there submits the form:

```tsx
<KraftForm schema={schema} onSubmit={save} afterFields={<p className="note">We reply within a day.</p>} />
```

`children` replace the rendered form instead: render `<FormRenderer />` among
them, or a layout of your own.

## Checking a schema

A schema is data — from a database, an API or another user — so check it before
trusting it:

```ts
import { validateSchema } from '@kraftwizard/forms-core';

const { valid, issues } = validateSchema(json);
// issues: [{ path: 'fields[3].name', code: 'duplicate-key', severity: 'error', message: '…' }]
```

It reports a missing `fields` array, malformed fields, duplicate ids, two fields
sharing one name (they would share one value), names such as `constructor`,
unregistered types, rule types nothing implements, unknown operators and
actions, references to no field, and computed fields whose dependencies loop.
In development builds the form logs these for every schema it renders.

Schemas written against an older contract are brought up to date with
`migrateSchema(schema)`; the renderer and the store apply it to every schema,
and it records `formatVersion` so the next contract change has a path too.

For form files, the package ships a JSON Schema (draft-07) of the structure,
so an editor or a CI step can check a form as it is written:

```json
{
  "$schema": "./node_modules/@kraftwizard/forms-core/schema.json",
  "id": "contact",
  "version": "1.0.0",
  "fields": []
}
```

It is also importable as `@kraftwizard/forms-core/schema.json`. JSON Schema cannot see
across fields, so duplicate ids and references to missing fields are left to
`validateSchema`.

### On the server

The main entry is a client module (`"use client"`), so in a Next.js Server
Component, Server Action or route handler its functions cannot be called.
`@kraftwizard/forms-core/server` carries the parts that run anywhere — checking,
upgrading and walking schemas, and the URL guards — with no directive and no
React:

```ts
import { validateSchema, migrateSchema } from '@kraftwizard/forms-core/server';

export async function POST(request: Request) {
  const schema = migrateSchema(await request.json());
  const { valid, issues } = validateSchema(schema);
  return Response.json({ valid, issues });
}
```

It also carries the form's logic — `evaluateFieldConditions`,
`resolveFieldState`, `computedValue` (after `setExpressionEvaluator`) and
the bounded `testPattern` — so a server can re-check a submission as the
browser did. A required field that a rule hides, or that sits in a hidden
container, was never asked for:

```ts
import { buildRefToKeyMap, resolveFieldState, walkValueFields, type FormSchema } from '@kraftwizard/forms-core/server';

/** The required fields this submission had to fill in. */
export function requiredKeys(schema: FormSchema, values: Record<string, unknown>): string[] {
  const refs = buildRefToKeyMap(schema);
  const resolve = (ref: string) => refs.get(ref) ?? ref;
  const shown = (field: FormSchema['fields'][number]) => resolveFieldState(field, values, resolve).visible;
  // A repeater's children are its item template, not fields of the form.
  const types = { get: (type: string) => (type === 'repeater' ? { ownsChildValues: true } : undefined) };
  const keys: string[] = [];
  walkValueFields(schema.fields, types, (field, ancestors) => {
    const state = resolveFieldState(field, values, resolve);
    if (state.visible && !state.disabled && state.props.required && ancestors.every(shown)) {
      keys.push(field.name ?? field.id);
    }
  });
  return keys;
}
```

To check a whole submission, use `validateValues` from
`@kraftwizard/forms-core/server/validate`. It runs the form store the renderer
runs — required fields, lengths, bounds, email, URL, pattern, phone, date
limits, custom validators and conditions — and answers with the values
`onSubmit` would have received, or the errors the form would show, keyed the
same way. It is an entry of its own because it carries the store; it too has
no directive and no React:

```ts
import { validateValues } from '@kraftwizard/forms-core/server/validate';
import type { FormSchema } from '@kraftwizard/forms-core/server';

export async function accept(schema: FormSchema, body: Record<string, unknown>) {
  const result = await validateValues(schema, body);
  if (!result.valid) return { status: 422, errors: result.errors };
  return { status: 201, values: result.values };
}
```

It always checks, whatever `settings.validateOnSubmit` says, and it is
stricter than the browser where only a request could differ. Each value must
have its type's shape, a choice must be one of its options (unless
`allowCustom`), and keys no field holds are dropped (`keepUnknownKeys: true`
keeps them). Computed fields are computed again, so a form with any needs
`setExpressionEvaluator` first, or `validateValues` throws. The built-in types
are known without the components; register custom types and validators on the
server too. Pass `{ timeZone }`, the respondent's (the browser's is
`Intl.DateTimeFormat().resolvedOptions().timeZone`), so `'today'` in date limits
and conditions is their today rather than the server's.

Patterns in a schema are other people's regular expressions run on other
people's input. Core refuses those that could backtrack for seconds (nested or
overlapping repeats, alternatives under a repeat) and tests at most 5,000
characters. On a server you can also run the patterns it accepts on a
linear-time engine:

```js
// npm install re2-wasm
import { RE2 } from 're2-wasm';
import { setPatternEngine } from '@kraftwizard/forms-core/server/validate';

setPatternEngine((source, flags) => new RE2(source, `${flags}u`));
```

It also carries the sensitive-field rule the renderer applies to unfinished
responses, so a server can apply it again to what it receives:

```ts
import { stripSensitiveValues, type FormSchema } from '@kraftwizard/forms-core/server';

export function keepPartial(schema: FormSchema, values: Record<string, unknown>) {
  return stripSensitiveValues(schema, values);
}
```

A field is sensitive when it is marked `sensitive: true`, of a sensitive type
(password, signature), or inside a container or embedded form marked so —
in a repeater's rows too. So is a field derived from one: a computed field
whose expression names one (even inside a string), or reads a field by a name
it works out (`$(name)`, `values[name]`), or is a function without
`dependencies`; the field a sensitive field's `copyToField` writes; and the
field a `setValue` rule testing one sets. It is one implementation, used by `onPartial` as
well, so the two can't disagree. Tell it about custom types with
`{ types: { get: (type) => … } }`, and about sections loaded at run time
with `{ sections: (key) => fields }`.

## `name` vs `id`

Both exist and they are not interchangeable.

- **`id`** is opaque and generated. The designer uses it for selection and
  drag-and-drop. It changes when a field is duplicated.
- **`name`** is the data key. It is what appears in the submitted payload, what
  a validation error is reported against, and what a conditional rule should
  reference.

Values are keyed by `name ?? id`. A field with no `name` still works, but
submits under its generated id — which no backend can consume. The designer
derives a `name` from the label automatically.

## Layout

Fields stack one per row. `columnSpan` places several on the same row, as a
share of a twelve-column grid — consecutive fields flow onto one row until the
twelve columns are spent, then a new row starts.

```ts
fields: [
  { id: 'f1', name: 'firstName', type: 'text',
    props: { label: 'First name', columnSpan: 6 } },
  { id: 'f2', name: 'lastName', type: 'text',
    props: { label: 'Last name', columnSpan: 6 } },
]
```

Containers lay their children out on the same grid, so `columnSpan` behaves
identically inside a `panel`, `card` or `wizardStep`. Containers that place
their own children — `container`, `columnGroup`, `repeater`, and the `wizard`
and `tabs` pickers — opt out through the `ownsChildLayout` flag on their
descriptor, which is also what a custom container should set.

Descriptors can also state their structure, and the designer enforces it:
`allowedChildTypes` (Tabs holds only Tabs), `allowedParentTypes` (a Tab
belongs in Tabs), `starterChildren` (what a new instance starts with) and
`ownsChildValues` (a Repeater's children are its item template, not form
fields).

A button submits only when told to:

```ts
{ id: 'submit', type: 'button',
  props: { label: 'Send', buttonType: 'submit' } }
```

## Computed values

A field can derive its value from the rest of the form:

```ts
{ id: 'total', name: 'total', type: 'number',
  props: { label: 'Total', readOnly: true },
  computed: {
    expression: 'round(subtotal + taxAmount, 2)',
    dependencies: ['subtotal', 'taxAmount'],
  } }
```

Expressions reference other fields by `name`, and may depend on other computed
fields. The form store recomputes them with every change, so a field that is
not on screen — a later wizard step, a repeater row's own total — is computed
too, and computing on load neither marks the form dirty nor calls `onChange`.
Computed fields whose declared `dependencies` form a cycle are reported in
the console and not computed; any other loop, through undeclared dependencies
or `setValue` rules, stops once the values fail to settle.

Core ships no parser, so install one once at start-up — until you do, a
computed field keeps whatever value it has and logs a warning:

```ts
import { setExpressionEvaluator } from '@kraftwizard/forms-core';
import { evaluateExpression } from '@kraftwizard/expressions';

setExpressionEvaluator(evaluateExpression);
```

A form can use pipes in its expressions — `email | domain`,
`company | default:"—" | upper` — by opting in as a whole, since it changes
what `|` means there (bitwise OR otherwise; write that as `(a | b)`):

```ts
const schema = {
  id: 'lead', version: '1', settings: { expressionPipes: true },
  fields: [
    { id: 'e', name: 'email', type: 'email' },
    { id: 'd', name: 'company', type: 'text', computed: { expression: 'email | domain', dependencies: ['email'] } },
  ],
};
```

On a server, pass the same setting to `computedValue(field, values,
resolveRef, undefined, { pipes: true })`.

To prefill a form from existing data rather than compute it, pass
`initialValues` keyed by each field's `name`.

## Conditional logic

```ts
{
  id: 'f3', name: 'companyName', type: 'text',
  props: { label: 'Company name' },
  conditions: [
    {
      when: { field: 'accountType', operator: 'equals', value: 'business' },
      then: { action: 'show' },
      else: { action: 'hide' },
    },
  ],
}
```

17 operators: `equals`, `notEquals`, `contains`, `notContains`, `startsWith`,
`endsWith`, `matches`, `gt`, `gte`, `lt`, `lte`, `isEmpty`, `isNotEmpty`, plus
long-form aliases of the four comparisons. Six actions: `show`, `hide`,
`enable`, `disable`, `setValue`, `setProps`.

Nest with `and` / `or`, which evaluate as `(base AND all(and)) OR any(or)`:

```ts
when: {
  field: 'country', operator: 'equals', value: 'US',
  and: [{ field: 'age', operator: 'gte', value: 21 }],
}
```

A rule whose `when.field` is empty is skipped entirely — neither branch runs.

A rule acts on the field it is written on, unless a branch names another with
`target` (an id or a name):

```ts
// On `country`: hide `state` outside the US.
{ when: { field: 'country', operator: 'notEquals', value: 'US' }, then: { action: 'hide', target: 'state' } }
```

`migrateSchema`, which the form applies to every schema, moves such a branch
onto its target, so it reads exactly as if it had been written there. A
`target` that names no field does nothing, and `validateSchema` reports it.

A `show` or `enable` rule with no `else` also means "and otherwise not": the
field is hidden (or disabled) until the rule holds. Several such rules are
alternatives — any one that holds shows the field.

What the rules decide is what validation and submission see:

- A hidden field — or one inside a hidden container — is not validated, and
  its value is left out of what `onSubmit` receives. Set
  `settings.submitHiddenFields: true` to submit hidden values anyway.
- A disabled field, whether its props or a rule disable it, is not validated,
  as in HTML. Its value is still submitted.
- `setProps` changes validation too: `{ required: true }` makes the field
  required, `{ required: false }` lifts a requirement (a declared `required`
  rule included), and props such as `min` or `pattern` bring their rules.

## Field actions

Actions run on a field's lifecycle events: `onChange`, `onBlur`, `onFocus`
(focus entering the field) and `onClick` (a click anywhere in it). A field's
actions for one event run in order, each finishing before the next starts.

```ts
{
  id: 'f1', name: 'shippingAddress', type: 'text',
  actions: {
    onChange: [
      { type: 'copyToField', params: { targetField: 'billingAddress' }, debounce: 300 },
    ],
  },
}
```

Built-ins: `log`, `clearField`, `copyToField`, `setFieldValue`,
`validateDependents`, `focusField`, `scrollToField`, `showAlert`, `navigate`,
`callApi`, `storeLocal`, `loadLocal`, `submit`, `reset`. `storeLocal` and
`loadLocal` keep to their own namespace: a `key` of `draft` is stored as
`kraftwizard:draft`, so a schema cannot reach the page's other storage.
`log` prints the values an unfinished response keeps: no sensitive field's
value (a password, a signature, a field marked `sensitive`), its own included,
which shows as `[sensitive]`.

Register your own per form:

```tsx
<KraftForm
  schema={schema}
  actions={{
    lookupPostcode: async (ctx) => {
      const res = await fetch(`/api/postcode/${ctx.value}`);
      ctx.setValue('city', (await res.json()).city);
    },
  }}
/>
```

Or globally, once at startup, with `registerAction(name, handler)`.

### Two actions are restricted by default

`navigate` refuses any URL that is not `http:`, `https:`, `mailto:` or `tel:`,
and opens new tabs with `noopener`. A schema is data — it may come from a
database, an API, or another user — so a `javascript:` URL in a form definition
must not execute.

`callApi` posts the user's form values to a URL named in the schema, which is a
data-exfiltration primitive if schemas are not fully trusted. It is **off**
until you opt in:

```tsx
<KraftForm schema={schema} allowedApiHosts={['api.example.com']} />
```

An allowlist entry is a hostname (any path on it) or a URL such as
`https://api.example.com/forms` (only that path and paths under it). A URL entry
is compared by its parts, its origin exactly and then its path at a `/`, so
`https://api.example.com` does not admit `https://api.example.com.evil.net`, and
`/forms` does not admit `/forms-admin`.

Its `params` take `url`, `method` (`GET`, `HEAD`, `POST` — the default — `PUT`
or `PATCH`; `GET` and `HEAD` send no body), `headers` (only `Content-Type`,
`Accept` and `Accept-Language` are sent), `fields`, and the names of registered
actions to run with the answer: `onSuccess` for a 2xx response and `onError`
for any other, each given the parsed body as `data.response` and the status as
`data.status`.

The body is `{ fieldId, value }` — the field the action is on — plus
`values` holding only the fields `fields` lists by name. Nothing else in the
form is sent.

## Rendering raw HTML

The `html` and `staticText` field types render escaped text by default. To
render real markup, supply a sanitizer:

```tsx
import { KraftForm } from '@kraftwizard/forms-core';
import { sanitize } from '@kraftwizard/sanitize-dompurify';

<KraftForm schema={schema} sanitize={sanitize} />
```

There is no built-in regex "sanitizer" — those are defeated by unquoted
handlers, `<svg onload>` and `<iframe srcdoc>`.

## Repeating groups

A `repeater`'s children are the fields of one item. Its value is an array of
records keyed by those fields' names, and each field keeps its own rules in
every item:

```ts
{ id: 'lines', name: 'lines', type: 'repeater', props: { minItems: 1 },
  children: [
    { id: 'sku', name: 'sku', type: 'text',
      props: { label: 'SKU', required: true } },
    { id: 'qty', name: 'qty', type: 'number', props: { label: 'Qty' } },
  ] }
// submits { lines: [{ sku: 'A-1', qty: 2 }, …] }
```

An item field's error is keyed by its path, so `onError` names the exact item:
`{ 'lines.1.sku': 'This field is required' }`. `itemFieldPath('lines', 1,
'sku')` builds the same key. A condition on an item field reads that item's
own fields first, so "show Serial when Type is Hardware" follows each item's
Type.

## Custom field types

Register a descriptor. Everything downstream — the palette, the property
editors, default values, PDF export — reads from it, so there is one place to
add a type rather than seven.

```tsx
import { registerFieldType } from '@kraftwizard/forms-core';

registerFieldType({
  type: 'rating',
  component: RatingField,
  label: 'Rating',
  category: 'field',
  defaultValue: 0,
  defaultProps: { max: 5 },
});
```

Give the type designer settings and validation from its own props:

```tsx
registerFieldType({
  type: 'rating',
  component: RatingField,
  label: 'Rating',
  category: 'field',
  properties: [
    { key: 'max', label: 'Number of stars', kind: 'number', min: 1, max: 10 },
    { key: 'icon', label: 'Icon', kind: 'select', choices: [
      { value: 'star', label: 'Star' }, { value: 'heart', label: 'Heart' },
    ] },
  ],
  // Which shared settings apply; defaults follow `isInput`.
  supports: { placeholder: false, size: false },
  // Rules every field of this type carries, derived from its props.
  impliedRules: (props) => (props.max ? [{ type: 'max', value: props.max }] : []),
});
```

Add types to `FieldPropsMap` for type-safe `props`:

```ts
declare module '@kraftwizard/forms-core' {
  interface FieldPropsMap {
    rating: { max: number; icon?: 'star' | 'heart' };
  }
}
```

Because the type union keeps an open `string` member for custom types, TS will
not reject bad `props` inside a bare array literal. Use `defineField` when you
want the narrowing.

A component that needs form state beyond its own props (errors elsewhere, the
submit count) reads it with `useFormState`, which re-renders only when the
selected slice changes:

```tsx
const submitCount = useFormState((s) => s.submitCount);
```

`s.visibleErrorCount()` is how many errors are on fields on screen, as the
form's "fields need attention" counts them: an error on a hidden field, or on
a key no field holds, is left out. A form rebuilt for a changed schema checks
its touched fields again under the new one, so an error whose rule has gone
goes too; an error set from outside (`setErrors`) stays.

## Values and languages

- **Dates** are calendar dates, `YYYY-MM-DD`, and date-times local wall-clock
  time, `YYYY-MM-DDTHH:mm`. Neither shifts with the user's time zone. Use
  `parseLocalDate` / `formatLocalDate` (exported) rather than
  `new Date('YYYY-MM-DD')`, which parses as UTC.
- **Phone numbers** are E.164, `+919876543210`.
- **Option values** keep their type: `{ value: 1 }` submits `1`.
- **Validation messages** and component text follow the form's language
  (`locale` prop or `settings.locale`; English, Spanish and French ship),
  messages already on screen included when it switches (see Languages below). Register more with
  `registerLocale`; a code finds its exact locale, else its language, else any
  locale of that language (`de-AT` → `de-DE`; `es_ES` reads as `es-ES`).
  A message can have plural forms, chosen by its `count`:
  `{ one: '{count} item', other: '{count} items' }`.
- **Direction** follows the language: an Arabic, Hebrew, Persian or Urdu form
  lays out right to left, registered locale or not (`settings.direction`
  overrides).
- **Types imply rules**: an email field checks email format, a number its
  `min`/`max`, a text field its length and `pattern`, a date its limits.
- **Blank isn't 0.** `null * 2` is 0, so a computed field lists what it can't
  be worked out without in `blankWhen`: `{ expression: 'total * 900', blankWhen:
  ['total'] }` stays blank until `total` has a value, and `readings.add` is blank
  while no row of `readings` has one. A result that is no finite number
  (`95 / 0`) is blank too. A table's computed columns do this by themselves.
- **Spaces alone are blank**, for `required`, `blankWhen`, a table's totals and
  the `isEmpty` and `isNotEmpty` conditions: an answer of `"   "` is no answer.
  A list of only blank values (`["  ", null]`) is empty to `isEmpty` too. A list
  holding a record isn't, even a blank row, so a condition on a repeater still
  showing its starter row reads it as having an entry, where `required` reads
  it as blank.
- **Read-only presets stand.** A field with `readOnly` and a `defaultValue`, and
  a table's `fixedRows`, are put back by `validateValues`, whatever a request
  sends.
- **A controlled document** carries `document: { number, revision, issued,
  header, footer }`, shown above and below the form when set.
- **Expressions can be checked** with `validateSchema(schema, { expressions:
  schemaExpressionIssues })`, from `@kraftwizard/expressions/checks`: syntax, unknown
  functions and names, `sum(a, b)`, and `^`, which is XOR here (`**` is power).
- **A table's answers elsewhere**, for code that writes them out (the designer's
  filled PDF report does): `tableRows(props)` gives its rows with their presets,
  `tableHeaderRows(columnGroups, columnCount)` its header rows over the columns
  they stand above, and `tableTotal(rows, column)` a column's total, blank as
  the form shows it. The last two are on `@kraftwizard/forms-core/server` too.

## Languages

English is built in. Spanish and French ship in their own entry, so a page of
English forms never downloads them:

```ts
// once, at startup: Spanish and French from the first paint, server rendering included
import '@kraftwizard/forms-core/locales';
```

Without that import they load the first time a form asks for `es` or `fr`:
the form shows English until they arrive, then switches, and a development
build says so in the console, naming the import. The designer imports them
itself, and `validateValues` fetches them for the first check in `es` or `fr`.

### The form's own text in other languages

A field's own text (its label, placeholder, help, option labels and the
messages its rules give) is translated in the schema, under `translations`,
by locale tag. The form reads the entry for its locale: the exact tag, else
the language, else what is written in `props`. The form's title and
description do the same under `settings.translations`.

```json
{
  "id": "size",
  "type": "select",
  "props": { "label": "Size", "options": [{ "value": 1, "label": "Small" }] },
  "validation": [{ "type": "required", "message": "Choose a size" }],
  "translations": {
    "es": { "label": "Talla", "options": { "1": "Pequeña" }, "messages": { "required": "Elija una talla" } }
  }
}
```

An entry replaces text props by name, so a wizard's `nextLabel` or a static
field's `content` translate the same way. Options go by value and messages by
rule type (or a custom rule's `validator`). A server's render is translated
from the first paint, and a schema without `translations` is unchanged.
`translateSchema(schema, locale)` gives the translated schema itself.

## Two forms on one page

Everything is scoped to the provider: the store, the sanitizer, the theme, the
action registry, the `callApi` allowlist and pending debounce timers. Two forms
with different themes, locales and action sets can coexist, and nothing leaks
between requests during SSR.

So are DOM ids: each field's id carries a prefix unique to its form
(`kwf-r1-email`), so two forms whose fields share ids repeat none. Name a field
in an action by its `id` or `name`, not by its DOM id. Pass `idPrefix` to choose
the prefix, or `idPrefix=""` to use the field ids as they are.

## License

MIT
