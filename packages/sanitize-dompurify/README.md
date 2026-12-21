# @kraftwizard/sanitize-dompurify

DOMPurify-backed sanitizer for
[KraftWizard Forms](https://forms.kraftwizard.com)'s HTML-rendering fields.

MIT licensed.

```bash
npm install @kraftwizard/sanitize-dompurify
```

## Usage

```tsx
import { KraftForm } from '@kraftwizard/forms-core';
import { sanitize } from '@kraftwizard/sanitize-dompurify';

<KraftForm schema={schema} sanitize={sanitize} />;
```

That is the whole API.

## Why it is a separate package

The `html` and `staticText` field types render escaped **text** when no
sanitizer is configured. That is the secure default, and it means a form that
never renders markup does not pay for 20 kB of DOMPurify.

Opting in is a deliberate act, which is the right shape for a decision about
whether author-supplied HTML reaches `dangerouslySetInnerHTML`.

## What it replaced

KraftWizard previously shipped a hand-rolled sanitizer: three regexes that
stripped `<script>` tags and quoted `on*=` handlers. All three are trivially
defeated:

```html
<img src=x onerror=alert(1)>        <!-- unquoted handler -->
<svg onload=alert(1)>               <!-- not a script tag -->
<a href="javascript:alert(1)">      <!-- not an attribute handler -->
<iframe srcdoc="<script>…"></iframe>
```

Regex-based HTML sanitization does not work. This wraps
[DOMPurify](https://github.com/cure53/DOMPurify), which parses the document
rather than pattern-matching it.

## Configuration

The default profile allows common formatting, links, lists and tables. It
forbids `script`, `style`, `iframe`, `object`, `embed`, `form` and `input`
outright, drops every `on*` handler and `javascript:` URL, and rejects `data-*`
and `class` attributes. (`class` would reach the utilities KraftWizard's
stylesheet ships, such as `fixed inset-0 z-50`, and let markup cover the page.
Add it back with `allowedAttributes` only for HTML you write yourself.)

```tsx
import { createSanitizer } from '@kraftwizard/sanitize-dompurify';

const sanitize = createSanitizer({
  allowedTags: ['b', 'i', 'em', 'strong', 'a', 'p', 'br'],
  allowedAttributes: ['href', 'title'],
});
```

| Option | Effect |
|---|---|
| `allowedTags` | **Replaces** the default tag list |
| `allowedAttributes` | **Replaces** the default attribute list |
| `allowImages` | Adds `<img>` and its `src`/`alt`/`width`/`height` |

`<img>` is off by default because an image URL is an outbound request that
leaks the viewer's IP address and can be used to track them — a schema author
should not be able to add one implicitly.

## Server rendering

DOMPurify needs a DOM. There is none during SSR, so `sanitize()` returns `''`
rather than passing markup through unsanitized; the client render fills it in.
An empty flash is a better failure than a stored XSS.

## Tested against the real thing

The suite runs 18 payloads that defeat regex-based sanitization — unquoted and
quoted handlers, `<svg onload>`, `<body onload>`, entity-encoded
`java&#115;cript:`, `<iframe srcdoc>`, `<scr<script>ipt>`, `style` with a
`javascript:` URL, `formaction`, `<meta http-equiv=refresh>`, `<base href>`,
`ontoggle`, `onstart` and `<svg><animate onbegin>` — and asserts that no
executable surface survives any of them.

## License

MIT
