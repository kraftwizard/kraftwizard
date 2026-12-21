`@kraftwizard/sanitize-dompurify` is the DOMPurify-based sanitizer for the HTML and Static Text fields of KraftWizard forms. This first release makes sanitized HTML appear on server-rendered pages.

**Highlights**

- Server-rendered pages show HTML fields: their text renders on the server and while hydrating, then switches to the sanitized HTML, so Next.js and Remix pages no longer show them blank.
- Links with a `target` always get `rel="noopener noreferrer"`, whatever `rel` the HTML gave.
- The default profile leaves out the `class` attribute, so HTML can't use the forms stylesheet's utility classes to cover the page; `createSanitizer({ allowedAttributes })` allows it.
- DOMPurify 3.4.16 or later is required, the first release with fixes for GHSA-p98j-92pf-mc4p and GHSA-6688-9rhm-gjv2.

**Upgrading:** this is the first published release, so there is nothing to migrate. If you tried a preview build, the details below include a migration note for each change that affects it.

The full list of changes follows.
