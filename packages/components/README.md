# @kraftwizard/forms-components

64 accessible React form components for
[KraftWizard Forms](https://forms.kraftwizard.com), in one coherent design
system with no UI-kit dependency.

MIT licensed.

```bash
npm install @kraftwizard/forms-core @kraftwizard/forms-components
```

## Usage

```tsx
import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';

registerAllComponents();
```

`registerAllComponents()` is idempotent — call it once at startup, or at module
scope. It keeps a type or alias you registered yourself (your own `text`, say)
whichever runs first; `registerAllComponents({ override: true })` replaces them
with the built-ins.

The stylesheet is **not** imported as a side effect of the JS entry. Importing
it explicitly is what lets your bundler tree-shake the entry point, and it keeps
a CSS-less environment (a test runner, an RSC boundary) from choking on a
component import.

Every field renders on a server (`renderToString`, Next.js) without a React
warning, and the browser's first render matches it.

## What's in the box

| Category | Types |
|---|---|
| **Text** | `text` `textarea` `email` `password` `search` `url` `phone` `numberFormat` `patternFormat` `richtext` |
| **Numeric** | `number` `range` `slider` `rating` |
| **Choice** | `select` `multiselect` `autocomplete` `checkbox` `checkboxGroup` `radio` `switch` `tags` `matrix` |
| **Date & time** | `date` `datetime` `dateRange` `time` |
| **Files & media** | `file` `image` `signature` `color` |
| **Structure** | `container` `column` `columnGroup` `cell` `headerCell` `slot` `table` `repeater` `panel` `card` `wizard` `wizardStep` `tab` `tabs` `modal` `embeddedForm` |
| **Display** | `heading` `label` `staticText` `html` `link` `divider` `spacer` `alert` `progress` `progressCircle` `breadcrumb` `menu` `tooltip` `placeholder` `qrcode` |
| **Actions** | `button` `reset` |

Type strings are case-sensitive: `richtext`, not `richText`. The map
(`googleMap`) ships separately, in `@kraftwizard/forms-components/google-map`.

84 type strings resolve in total, counting aliases (`input` → `text`,
`dropdown` → `select`, `map` → `googleMap`, and so on).

## Accessibility

Every component is tested with `axe` on every release, and because the suite
iterates the registry rather than a hand-written list, a newly registered type
is covered the moment it is added.

Concretely, that means: labels bound with `htmlFor`, errors announced through
`aria-errormessage` + `role="alert"`, helper text via `aria-describedby`,
`aria-invalid` / `aria-required` emitted only when true, composite controls
(matrix, checkbox group, signature) labelled as groups, and `role="grid"` with
`scope` on the tabular types.

Modals and menus are built on Radix primitives, so focus trapping, focus
restoration and typeahead are real rather than approximated. The signature pad
offers a type-your-name alternative, because a canvas cannot be made
keyboard-accessible by adding ARIA to it.

The HTML `name` attribute carries the field's data key, not its generated id, so
browser autofill works.

## Styling

Components resolve every colour, radius and spacing through `--kwf-*` custom
properties, so you can restyle without touching a class name:

```css
[data-kwf-theme='default'] {
  --kwf-primary: #6d28d9;
  --kwf-radius: 10px;
}
```

Or install [`@kraftwizard/forms-themes`](https://www.npmjs.com/package/@kraftwizard/forms-themes)
for five prebuilt themes.

Tailwind's Preflight is **not** included in `styles.css`. It is a global reset —
it zeroes margins on `<h1>` and restyles `<body>` — and shipping it inside a
library stylesheet would silently rewrite your document. Your app owns the
reset.

Nothing else in `styles.css` reaches your page either. The utility classes the
components use apply only inside a form (`.kwf-root`), and every other class,
keyframe and Tailwind variable is KraftWizard's own, so your app's Tailwind or
Bootstrap `.hidden`, `.flex`, `.container` and `.collapse` behave exactly as
they did before you added a form.

### Which stylesheet?

- **`styles.css`, the default.** Its rules are in no cascade layer, so they
  beat your app's global element styles (`button {}`, `input {}`, a reset)
  inside a form, by specificity as usual.
- **`styles.layer.css`, for apps on Tailwind v4 or other cascade layers.** The
  same rules in a `kwf` layer placed after `base` and before `components` and
  `utilities`: your utilities on a field (`className: 'bg-amber-50'`) win, and
  Tailwind's Preflight doesn't restyle the form. Import it **before** your own
  CSS, so its first line sets the order of the layers:

```css
/* app.css */
@import '@kraftwizard/forms-components/styles.layer.css';
@import 'tailwindcss';
```

Or name the order yourself at the top of your CSS:
`@layer theme, base, kwf, components, utilities;`. Rules of yours outside any
layer still beat everything in a layer, the form's included.

## Worksheets

A `table` with fixed rows holds a technical worksheet: some columns preset,
some filled in, some worked out per row, with a total below.

```tsx
import type { FormSchema } from '@kraftwizard/forms-core';

export const sheet: FormSchema = {
  id: 'readings',
  version: '1.0.0',
  fields: [
    {
      id: 'readings',
      name: 'readings',
      type: 'table',
      props: {
        label: 'Readings',
        columns: [
          { id: 'minutes', header: 'Minutes', kind: 'readOnly', type: 'number' },
          { id: 'load', header: 'Load', type: 'number', unit: 'kN', required: true },
          { id: 'weight', header: 'Weight', kind: 'readOnly', type: 'number' },
          { id: 'weighted', header: 'Weighted', kind: 'computed', expression: 'load * weight', total: 'sum' },
        ],
        fixedRows: [{ minutes: 0, weight: 1 }, { minutes: 30, weight: 2 }, { minutes: 60, weight: 1 }],
      },
    },
    {
      id: 'charge',
      name: 'charge',
      type: 'number',
      props: { label: 'Charge', unit: 'C', decimals: 0, displayOnly: true },
      computed: { expression: 'sumOf(readings, "weighted") * 900', blankWhen: ['readings.weighted'] },
    },
  ],
};
```

- **`fixedRows`** sets the rows, as presets by column id. Their number can't
  change, and `readOnly` columns can't either, in the browser or in a request.
- **`kind`** says who fills a column: `entry` (the default), `readOnly`, or
  `computed`, whose `expression` reads the row's cells by column id and the
  form's fields. It's worked out by the form, and again by `validateValues`. A
  row stays blank until the cells it names have values.
- **`total`** (`sum`, `avg`, `min`, `max`, `count`) adds a footer; blanks count
  for nothing, and `sumOf(rows, key)` reads the same column from a formula.
  `count` is the cells filled, in a column of any type, not counting unticked
  boxes.
- **`columnGroups`** puts headers above the columns: `{ header, span, rowSpan }`,
  one row of them, or a list of rows for more than two levels.
- **`unit`** and **`decimals`** apply to a column, and to a `number` field;
  `decimals` changes what is shown, never what is stored. `displayOnly` on a
  computed `number` or `text` field shows a result rather than an input.

On a narrow form each row becomes a card of labelled cells. A table without
these props is drawn as it always was.

## Files

A file field's value is a list of `{ name, size, type, file }`, where `file` is
the browser's `File`. `JSON.stringify` writes a `File` as `{}`, so post a form
with files as `FormData`:

```tsx
import { KraftForm } from '@kraftwizard/forms-core';
import { toFormData } from '@kraftwizard/forms-components';

<KraftForm
  schema={schema}
  handlers={{ onSubmit: (values) => fetch('/api/apply', { method: 'POST', body: toFormData(values) }) }}
/>;
```

Each file goes under its field's name (a file inside a repeater item under its
item path, `lines.0.doc`); other values go as text or JSON. `maxSize` takes
bytes or a size with its unit (`"5MB"`). `accept` and `maxSize` are checked in
the browser only — check uploads on the server as well.

On the server, `fromFormData(schema, await request.formData())` from
`@kraftwizard/forms-core/server/validate` gives the values back as the form
held them, numbers, ticks, choices, lists and files included, ready for
`validateValues`.

## The catalogue, on a server

`@kraftwizard/forms-components/catalogue` gives the built-in types as data, with
no React and no `"use client"`, for tools that read them where the components
can't load: `builtInDescriptors` (the main entry's, without `component`),
`PROPERTIES` (each type's settings), `supportsFor` and `builtInTypeFacts`.

```ts
import { builtInDescriptors, PROPERTIES } from '@kraftwizard/forms-components/catalogue';
```

## Google Maps

`googleMap` lives behind its own entry point because
`@react-google-maps/api` is an optional peer dependency:

```bash
npm install @react-google-maps/api
```

```tsx
import { registerAllComponents } from '@kraftwizard/forms-components';
import { registerGoogleMap } from '@kraftwizard/forms-components/google-map';

registerAllComponents();
registerGoogleMap();
```

If it were exported from the main entry, every consumer who had not installed
the peer would fail to build — bundlers resolve the whole import graph
statically, so a missing specifier is a hard error even for a component that is
never rendered. `React.lazy` does not help; it defers execution, not
resolution.

## License

MIT
