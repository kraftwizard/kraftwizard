# KraftWizard Forms

A React form builder: JSON-driven forms, 64 accessible components, a
drag-and-drop designer, conditional logic, and CSP-safe expressions.

[![npm](https://img.shields.io/npm/v/@kraftwizard/forms-core.svg)](https://www.npmjs.com/package/@kraftwizard/forms-core)
![React 18 | 19](https://img.shields.io/badge/react-18%20%7C%2019-blue.svg)
![TypeScript 5](https://img.shields.io/badge/typescript-5-blue.svg)

## Open core

| Package | What it is | License |
|---|---|---|
| [`@kraftwizard/forms-core`](packages/core) | Schema, store, renderer, engines | MIT |
| [`@kraftwizard/forms-components`](packages/components) | 64 accessible field components | MIT |
| [`@kraftwizard/forms-themes`](packages/themes) | 5 CSS themes | MIT |
| [`@kraftwizard/expressions`](packages/expressions) | No-eval expression evaluator | MIT |
| [`@kraftwizard/sanitize-dompurify`](packages/sanitize-dompurify) | HTML sanitizer adapter | MIT |
| [`@kraftwizard/forms-builder`](packages/builder) | Drag-and-drop designer | **Commercial** |

Everything needed to *render* forms is MIT and always will be. The visual
designer is commercial — free to evaluate without a time limit, licence
required for production. See [packages/builder/LICENSE.md](packages/builder/LICENSE.md).

## Quick start

```bash
npm install @kraftwizard/forms-core @kraftwizard/forms-components
```

```tsx
import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';

registerAllComponents();

const schema = {
  id: 'contact',
  version: '1.0.0',
  fields: [
    {
      id: 'f1',
      name: 'fullName',
      type: 'text',
      props: { label: 'Your name', required: true },
      validation: [{ type: 'required', message: 'Name is required' }],
    },
    {
      id: 'f2',
      name: 'email',
      type: 'email',
      props: { label: 'Email address', placeholder: 'name@example.com' },
      validation: [{ type: 'email', message: 'Invalid email address' }],
    },
    {
      id: 'f3',
      name: 'message',
      type: 'textarea',
      props: { label: 'Message', rows: 4 },
    },
    { id: 'f4', type: 'button', props: { label: 'Send', buttonType: 'submit' } },
  ],
};

export function Contact() {
  return <KraftForm schema={schema} handlers={{ onSubmit: (v) => console.log(v) }} />;
}
```

Submitting logs `{ fullName: '…', email: '…', message: '…' }`.

### Give every field a `name`

`id` is opaque and generated; `name` is the data key. Values are stored under
`name ?? id`, so a field without a name submits as `{"text-1738169400123": "…"}`,
which no backend can consume. The designer derives a name from the label
automatically; when hand-writing a schema, set it.

### Registering in the Next.js App Router

Register the components in client code — the file that renders `<KraftForm>`,
or a `'use client'` module it imports. `@kraftwizard/forms-components` is client code,
so calling `registerAllComponents()` from a Server Component such as a root
layout throws.

```tsx
'use client';

import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';

registerAllComponents();

export function SignupForm({ schema }: { schema: FormSchema }) {
  return <KraftForm schema={schema} onSubmit={(values) => console.log(values)} />;
}
```

A type registered after a form is on screen is picked up — the form rebuilds,
keeping what was typed — and in development a field whose type is not
registered says so in the console.

## The designer

```tsx
'use client';

import { FormBuilder } from '@kraftwizard/forms-builder';
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-builder/styles.css';

export default function Designer() {
  return <FormBuilder onSave={(schema) => save(schema)} />;
}
```

The designer registers the built-in field types itself. It keeps one thing on
the user's machine: an autosaved draft in `localStorage`, under a
`storageKey` you give each user and form (see
[the designer's README](packages/builder#persistence)); `onSave` is where the
form is stored.

The canvas mounts the **real** renderer in design mode and decorates each field
with selection chrome, rather than drawing approximations. Canvas, preview,
published form and PDF export are one code path.

## Components

64 field types, 84 type strings counting aliases. Text, numeric, choice, date,
file, layout, display and action categories — see
[the components README](packages/components#whats-in-the-box) for the full
table.

Every one is `axe`-tested on every release, and because the suite iterates the
registry rather than a hand-written list, a new type is covered the moment it
is registered.

## Conditional logic

```json
{
  "id": "f5",
  "name": "additionalInfo",
  "type": "textarea",
  "conditions": [
    {
      "when": { "field": "hasComments", "operator": "equals", "value": true },
      "then": { "action": "show" },
      "else": { "action": "hide" }
    }
  ]
}
```

17 operators, 6 actions, nestable with `and` / `or`. Reference other fields by
`name`.

## Validation

Built in: `required`, `minLength`, `maxLength`, `min`, `max`, `pattern`,
`email`, `url`.

```tsx
import { registerValidator } from '@kraftwizard/forms-core';

registerValidator('strongPassword', (value) => {
  if (String(value).length < 8) return 'Must be at least 8 characters';
  if (!/[A-Z]/.test(String(value))) return 'Must contain an uppercase letter';
  return undefined;
});
```

## Themes

```ts
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-themes/dark.css';
```

`default`, `dark`, `material`, `bootstrap`, `compact`. Themes are scoped to
`[data-kwf-theme]`, so two forms on a page can use different ones. Custom themes
are a set of `--kwf-*` custom properties — no build step.

## Security

Four things KraftWizard does not do, because a schema is data and may come from a
database, an API, or another user:

- **No `eval`.** Computed expressions parse to an AST and run through an
  allowlist interpreter. Works under a strict CSP with no `unsafe-eval`.
- **No raw HTML by default.** `html` and `staticText` render escaped text
  unless you install a sanitizer. There is no regex "sanitizer" — those are
  defeated by `<svg onload>` and unquoted handlers.
- **No unvetted navigation or exfiltration.** The `navigate` action rejects
  `javascript:` URLs and opens tabs with `noopener`; the `callApi` action is
  off until you allowlist hosts, and remote options (`optionsUrl`) and
  embedded forms (`formUrl`) load only from the page's own origin or a host
  in that same `allowedApiHosts` list. Pass `fetcher` to send credentials.
- **No styling outside the field.** A field's `style` and `className` keep
  sizing, spacing, colour, type and flex/grid settings, and lose positioning
  (`position`, `inset`, `z-index`, transforms, and utilities like `fixed`) and
  `url(…)` values, so a schema cannot draw over the page or load a tracker.
  The sanitizer drops `class` from HTML for the same reason. For schemas you
  write yourself, `trustSchemaStyles` applies them as they are.

## Browser support

The stylesheets use `color-mix()` and `:has()`, so forms look as designed in
Chrome and Edge 111+, Firefox 121+ and Safari 16.2+. Older browsers still
render working forms, without some tints and alignment.

The packages run on React 18 and 19. CI runs the unit tests on both, and on
each builds a Vite app and a Next.js app from the packed packages: in
Chromium, a form is filled in, shows a field by its rule and submits its
values, a select opens under a nonce-only `style-src`, and the designer adds
a field and previews it.

## Node.js and TypeScript

The packages need Node.js 22 or later (`engines`), wherever they are installed,
built or run on a server: the maintained LTS lines, since Node.js 20 reached
its end of life in April 2026, and what CI tests. In the browser only the
browser matters.

Subpath entries (`@kraftwizard/forms-core/server/validate`,
`@kraftwizard/forms-builder/locales/es`, the `styles.css` files) are declared
in each package's `exports`, so TypeScript resolves them with
`"moduleResolution": "bundler"`, `"node16"` or `"nodenext"`. The old `"node"`
(`node10`) resolution reads no `exports` and cannot find them; the main
entries still resolve under it. Each release's declarations are checked under
`bundler` and under `node16` as ESM and as CommonJS.

## Server rendering and CSP

Forms render on the server and hydrate; in Next.js App Router the packages'
entries carry `"use client"`, so a server component can render
`<KraftForm>` directly, and the designer needs no `dynamic(…, { ssr: false })`
wrapper. For code that must run on the server — checking a schema in a route
handler, verifying a licence — use `@kraftwizard/forms-core/server` and
`@kraftwizard/forms-builder/server`, which carry no directive. To check a
submission with the form's own rules, use `validateValues` from
`@kraftwizard/forms-core/server/validate`.

Nothing evaluates strings as code, so a Content Security Policy without
`'unsafe-eval'` works. The components set inline `style` attributes, so
`style-src` needs `'unsafe-inline'`. The demo site runs under such a policy.

To keep `'unsafe-inline'` off `<style>` elements, pass your policy's nonce as
`nonce` on `<KraftForm>`, `<KraftFormProvider>` or `<FormBuilder>` (or wrap a
page of forms in `<StyleNonceProvider nonce>`). It reaches the `<style>`
elements the popups add — a select list's, and the scroll lock of selects,
menus and dialogs — so `style-src-elem` can be `'self' 'nonce-…'`. Server
rendering still writes `style` attributes, which `style-src-attr
'unsafe-inline'` allows.

## Versioning

The packages follow semantic versioning and release together. Until 1.0, a
minor version may change behaviour or remove an API, and its changelog says
how to move across; a patch version does not. A schema keeps working across
versions: `migrateSchema` brings an older one up to date, and the renderer
applies it.

## Development

```bash
git clone https://github.com/kraftwizard/kraftwizard.git
cd kraftwizard
npm install

npm run build       # all packages, in dependency order
npm run typecheck
npm test
npm run pack:check  # every exports path resolves inside the tarball
npm run attw        # types resolve for both import and require
npm run smoke       # tarballs install and build in scratch Vite + Next apps
npm run e2e         # real pointer drag, in a real browser

npm run dev -w @kraftwizard/forms-demo   # http://localhost:3000
```

```
packages/
├── core/                 @kraftwizard/forms-core
├── components/           @kraftwizard/forms-components
├── builder/              @kraftwizard/forms-builder
├── themes/               @kraftwizard/forms-themes
├── expressions/          @kraftwizard/expressions
├── sanitize-dompurify/   @kraftwizard/sanitize-dompurify
└── demo/                 The KraftWizard Forms site (Next.js), on the packages' source
```

## Status

0.1.0 — first release. Unit suites, plus a Playwright suite covering real
pointer drag.

Not yet: UI adapters for MUI / shadcn (planned for 0.3.0), and data-source-backed
option lists.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT for `core`, `components`, `themes`, `expressions` and
`sanitize-dompurify`. `@kraftwizard/forms-builder` is commercial —
[LICENSE.md](packages/builder/LICENSE.md).

© [AKSHITH JOBIRIN S](https://github.com/akshith-07)
