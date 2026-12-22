# KraftWizard Forms

**JSON-driven forms for React, with an embeddable drag-and-drop form builder.**

[![npm version](https://img.shields.io/npm/v/@kraftwizard/forms-core.svg?label=npm)](https://www.npmjs.com/package/@kraftwizard/forms-core)
[![CI](https://github.com/kraftwizard/kraftwizard/actions/workflows/ci.yml/badge.svg)](https://github.com/kraftwizard/kraftwizard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![React 18 | 19](https://img.shields.io/badge/react-18%20%7C%2019-blue.svg)
![TypeScript](https://img.shields.io/badge/types-TypeScript-blue.svg)

[Website](https://forms.kraftwizard.com) ·
[npm](https://www.npmjs.com/package/@kraftwizard/forms-builder) ·
[Changelog](packages/core/CHANGELOG.md) ·
[Report an issue](https://github.com/kraftwizard/kraftwizard/issues)

Describe a form as JSON and render it with `<KraftForm>`, or let your users
design forms themselves in `<FormBuilder>`, the same renderer with a visual
editor around it.

## Features

- **64 accessible field types:** text, number, choice, date, file, layout,
  display and action fields, each checked with axe on every release.
- **Drag-and-drop form builder:** embeddable in your app, with undo, preview,
  templates, themes, PDF export and 555 translatable interface strings.
- **Conditional logic:** show, hide, enable, disable or set fields, with 17
  operators and nested `and` / `or` groups.
- **Validation:** built-in rules, your own validators, and the same rules
  checked again on the server.
- **Secure by default:** no `eval`, no raw HTML unless you add a sanitizer,
  and network actions off until you allow their hosts. Works under a strict
  Content Security Policy.
- **Themes:** five CSS themes, or your own with `--kwf-*` custom properties.
- **Server rendering:** works in the Next.js App Router and any React 18 or 19
  app; ESM and CommonJS builds with full TypeScript types.

## Packages

| Package | Description | License |
|---|---|---|
| [`@kraftwizard/forms-core`](https://www.npmjs.com/package/@kraftwizard/forms-core) | Schema, form store, renderer and engines | MIT |
| [`@kraftwizard/forms-components`](https://www.npmjs.com/package/@kraftwizard/forms-components) | The 64 field components and their styles | MIT |
| [`@kraftwizard/forms-themes`](https://www.npmjs.com/package/@kraftwizard/forms-themes) | Five ready-made CSS themes | MIT |
| [`@kraftwizard/expressions`](https://www.npmjs.com/package/@kraftwizard/expressions) | Safe formula and condition evaluator, no `eval` | MIT |
| [`@kraftwizard/sanitize-dompurify`](https://www.npmjs.com/package/@kraftwizard/sanitize-dompurify) | DOMPurify adapter for HTML fields | MIT |
| [`@kraftwizard/forms-builder`](https://www.npmjs.com/package/@kraftwizard/forms-builder) | Drag-and-drop form builder | [Commercial](packages/builder/LICENSE.md) |

The packages are released together at one version. Everything needed to
render forms is MIT. The form builder is commercial: free to evaluate with no
time limit, and licensed for production use.

## Installation

To render forms:

```bash
npm install @kraftwizard/forms-core @kraftwizard/forms-components
```

To add the form builder:

```bash
npm install @kraftwizard/forms-builder @kraftwizard/forms-core @kraftwizard/forms-components
```

Requires React 18 or 19, and Node.js 22 or later wherever the packages are
built or run on a server.

## Quick start

```tsx
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';

registerAllComponents();

const schema: FormSchema = {
  id: 'contact',
  version: '1.0.0',
  fields: [
    { id: 'f1', name: 'fullName', type: 'text', props: { label: 'Your name', required: true } },
    {
      id: 'f2',
      name: 'email',
      type: 'email',
      props: { label: 'Email address', placeholder: 'name@example.com' },
      validation: [{ type: 'email', message: 'Enter a valid email address' }],
    },
    { id: 'f3', name: 'message', type: 'textarea', props: { label: 'Message', rows: 4 } },
  ],
};

export function ContactForm() {
  return <KraftForm schema={schema} onSubmit={(values) => console.log(values)} />;
}
```

Submitting logs `{ fullName: '…', email: '…', message: '…' }`. Values are keyed
by each field's `name`, so give every field one; the form builder derives it
from the label.

## The designer

```tsx
'use client';

import { FormBuilder } from '@kraftwizard/forms-builder';
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-builder/styles.css';

export default function Designer() {
  return (
    <FormBuilder
      licenseKey={process.env.NEXT_PUBLIC_KRAFTWIZARD_LICENSE}
      onSave={async (schema) => {
        await fetch('/api/forms', { method: 'POST', body: JSON.stringify(schema) });
      }}
    />
  );
}
```

- `onSave` receives the form as JSON: store it, and render it later with
  `<KraftForm schema={…}>`.
- Pass a saved form back as `initialSchema` to edit it.
- The canvas runs the real renderer, so what users design is exactly what they
  publish.
- Without a `licenseKey` the builder is fully functional and shows an
  evaluation watermark on domains other than `localhost`.

All props, theming, translations and persistence are documented in the
[form builder README](packages/builder#readme).

## Guides

### Conditional logic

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

17 operators and 6 actions, nestable with `and` / `or`. Conditions refer to
other fields by `name`.

### Validation

Built-in rules: `required`, `minLength`, `maxLength`, `min`, `max`, `pattern`,
`email` and `url`. Add your own:

```ts
import { registerValidator } from '@kraftwizard/forms-core';

registerValidator('strongPassword', (value) => {
  if (String(value).length < 8) return 'Must be at least 8 characters';
  if (!/[A-Z]/.test(String(value))) return 'Must contain an uppercase letter';
  return undefined;
});
```

To check a submission on the server with the form's own rules, use
`validateValues` from `@kraftwizard/forms-core/server/validate`.

### Themes

```ts
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-themes/dark.css';
```

Choose from `default`, `dark`, `material`, `bootstrap` and `compact`. Themes are
scoped to `[data-kwf-theme]`, so two forms on one page can use different ones.
A custom theme is a set of `--kwf-*` custom properties, with no build step.

## Server rendering and CSP

Forms render on the server and hydrate. In the Next.js App Router the
packages' entry points carry `"use client"`, so a Server Component can render
`<KraftForm>` or `<FormBuilder>` directly, with no `dynamic(…, { ssr: false })`
wrapper. Call `registerAllComponents()` in client code: the file that renders
the form, or a `'use client'` module it imports. Calling it from a Server
Component, such as a root layout, throws.

For code that must run on the server, such as checking a schema in a route
handler or verifying a licence, use `@kraftwizard/forms-core/server` and
`@kraftwizard/forms-builder/server`, which carry no directive.

Nothing evaluates strings as code, so a Content Security Policy without
`'unsafe-eval'` works. The components set inline `style` attributes, so
`style-src` needs `'unsafe-inline'`.

To keep `'unsafe-inline'` off `<style>` elements, pass your policy's nonce as
`nonce` on `<KraftForm>`, `<KraftFormProvider>` or `<FormBuilder>`, or wrap a
page of forms in `<StyleNonceProvider nonce>`. It reaches the `<style>`
elements that select lists, menus and dialogs add, so `style-src-elem` can be
`'self' 'nonce-…'`. Server rendering still writes `style` attributes, which
`style-src-attr 'unsafe-inline'` allows.

## Security

A schema is data that may come from a database, an API or another user, so
KraftWizard treats it as untrusted:

- **No `eval`.** Expressions are parsed and run by an allowlist interpreter.
- **No raw HTML by default.** HTML fields render as text until you pass a
  sanitizer such as `@kraftwizard/sanitize-dompurify`.
- **No unvetted network access.** `javascript:` URLs are rejected, the
  `callApi` action is off until you allow its hosts, and remote options and
  embedded forms load only from your own origin or those hosts.
- **No styling outside the field.** A schema can't position content over the
  page or load images through CSS, unless you mark your schemas as trusted
  with `trustSchemaStyles`.

To report a vulnerability, see the [security policy](packages/core/SECURITY.md).

## Requirements

| | Supported |
|---|---|
| React | 18 and 19 |
| Node.js | 22 or later |
| TypeScript | `"moduleResolution"` set to `"bundler"`, `"node16"` or `"nodenext"` |
| Modules | ESM and CommonJS |

The older `"node"` (`node10`) resolution doesn't read `exports`, so it finds
the main entries but not subpaths such as
`@kraftwizard/forms-core/server/validate`.

## Browser support

Forms look as designed in Chrome and Edge 111+, Firefox 121+ and Safari 16.2+.
Older browsers still render working forms, without some tints and alignment.

Every release is tested on React 18 and 19, built into Vite and Next.js apps
from the packed packages, and run in Chromium, Firefox, WebKit and on Android
and iPhone, with accessibility checks in light and dark mode. Each package is
published from GitHub Actions with npm provenance.

## Versioning

KraftWizard follows [semantic versioning](https://semver.org). Before 1.0, a
minor version may change behaviour or remove an API, and its changelog
explains how to upgrade; a patch version does not. Saved schemas keep working
across versions: `migrateSchema` brings an older one up to date, and the
renderer applies it for you.

## Roadmap

- **KraftWizard Workflow:** an MIT workflow runtime (`@kraftwizard/workflow-core`)
  and an embeddable workflow builder (`@kraftwizard/workflow-builder`), developed
  in this repository and coming to npm next.
- UI adapters for MUI and shadcn/ui.
- Option lists backed by data sources.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to
set up the repository, run the tests and propose a change.

```bash
git clone https://github.com/kraftwizard/kraftwizard.git
cd kraftwizard
npm install
npm run build && npm test
npm run dev -w @kraftwizard/forms-demo   # http://localhost:3000
```

### Contributors

- Akshith Jobirin S ([@akshith-07](https://github.com/akshith-07))

## License

The form renderer packages (`forms-core`, `forms-components`, `forms-themes`,
`expressions` and `sanitize-dompurify`) and `workflow-core` are
[MIT](LICENSE). `@kraftwizard/forms-builder` and `@kraftwizard/workflow-builder`
are commercial software; see their licences:
[forms-builder](packages/builder/LICENSE.md),
[workflow-builder](packages/workflow-builder/LICENSE.md).

© Ciranta IT
