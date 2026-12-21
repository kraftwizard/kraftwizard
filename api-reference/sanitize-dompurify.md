# @kraftwizard/sanitize-dompurify API reference

DOMPurify-backed sanitizer for KraftWizard's HTML-rendering fields

Every export of every entry point, with its declaration and documentation,
generated from the published types by `npm run api:docs -- --update`. Not
published: it lives beside the packages, and CI checks it is current.

- [`@kraftwizard/sanitize-dompurify`](#kraftwizardsanitize-dompurify)

## `@kraftwizard/sanitize-dompurify`

### createSanitizer

*function*

Build a sanitizer with a custom profile.

```ts
function createSanitizer(options?: SanitizeOptions): (html: string) => string;
```

### default

*function*

Sanitize an HTML string.

Returns `''` when there is no DOM (server-side render), because emitting
unsanitized markup would be worse than emitting nothing. KraftWizard's HTML
fields therefore render their text on the server and while hydrating, and
switch to the sanitized HTML once the page is live in the browser.

```ts
function default(html: string): string;
```

### sanitize

*function*

Sanitize an HTML string.

Returns `''` when there is no DOM (server-side render), because emitting
unsanitized markup would be worse than emitting nothing. KraftWizard's HTML
fields therefore render their text on the server and while hydrating, and
switch to the sanitized HTML once the page is live in the browser.

```ts
function sanitize(html: string): string;
```

### SanitizeOptions

*interface*

```ts
interface SanitizeOptions {
    allowedTags?: string[];
    allowedAttributes?: string[];
    allowImages?: boolean;
}
```
