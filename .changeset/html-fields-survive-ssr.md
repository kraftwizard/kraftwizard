---
'@kraftwizard/forms-components': patch
'@kraftwizard/sanitize-dompurify': patch
---

Show HTML fields on server-rendered pages.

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
