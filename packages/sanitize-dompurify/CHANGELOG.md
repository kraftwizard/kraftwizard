# @kraftwizard/sanitize-dompurify

## 0.2.0

`@kraftwizard/sanitize-dompurify` is the DOMPurify-based sanitizer for the HTML and Static Text fields of KraftWizard forms. This first release makes sanitized HTML appear on server-rendered pages.

**Highlights**

- Server-rendered pages show HTML fields: their text renders on the server and while hydrating, then switches to the sanitized HTML, so Next.js and Remix pages no longer show them blank.
- Links with a `target` always get `rel="noopener noreferrer"`, whatever `rel` the HTML gave.
- The default profile leaves out the `class` attribute, so HTML can't use the forms stylesheet's utility classes to cover the page; `createSanitizer({ allowedAttributes })` allows it.
- DOMPurify 3.4.16 or later is required, the first release with fixes for GHSA-p98j-92pf-mc4p and GHSA-6688-9rhm-gjv2.

**Upgrading:** this is the first published release, so there is nothing to migrate. If you tried a preview build, the details below include a migration note for each change that affects it.

The full list of changes follows.

### Details

#### Patch Changes

- Require DOMPurify 3.5.0 or later.

  Every release up to 3.4.18 is covered by GHSA-qm7q-q8h9-jg8q and GHSA-hrxw-jjj6-2g2j, where `SAFE_FOR_TEMPLATES` output can reassemble a template expression when it's parsed again. The range moves from `^3.4.16` to `^3.5.0`, so an install can't keep an affected release.

- Require DOMPurify 3.4.16 or later.

  The range was `^3.0.0`, which let an install keep any DOMPurify up to 3.4.15,
  the releases covered by GHSA-p98j-92pf-mc4p and GHSA-6688-9rhm-gjv2. The range
  now starts at the first release with both fixed.

- A link with a `target` always gets `rel="noopener noreferrer"`, whatever `rel` the HTML gave: a schema's `rel="opener"` let the opened page redirect the form's tab.
- Show HTML fields on server-rendered pages.

  DOMPurify needs a DOM, so `@kraftwizard/sanitize-dompurify` returns `''` on the
  server, trusting that "the client render fills it in". It did not: React keeps
  the server's `innerHTML` when it hydrates and only logs a mismatch. In Next.js
  or Remix, where pages render on the server by default, every sanitized `html`
  or `staticText` field — the terms beside a consent box — stayed blank. Without a
  sanitizer, the server and the browser turned HTML into text differently
  (`&amp;`, the gap between paragraphs), which React reported as a mismatch too.

  HTML fields now render their text on the server and while hydrating, and switch
  to the sanitized HTML once the page is live; a page that was never
  server-rendered shows the HTML from its first render. Turning HTML into text is
  one algorithm everywhere: tags become spaces, entities are decoded, and scripts,
  styles and comments are dropped.

- Every package declares the Node versions it is tested on (`engines.node: >=22`); CI runs on Node 22 and 24 and releases on Node 24. Node 20 reached end of life on 30 April 2026.
- The default profile no longer allows the `class` attribute: with it, HTML in a field could use the forms stylesheet's utility classes (`fixed inset-0 z-50`) to cover the page. `createSanitizer({ allowedAttributes })` builds one that allows them, if your HTML needs classes.
