---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

A new image no longer carries the alt text "Image" (empty, i.e. decorative, until the author describes it). A link that opens a new tab or window says so to screen readers ("opens in a new tab", translated; new `ui.opensInNewTab` key), and `safeRel` hardens every target that opens a new browsing context — a named target such as `help` kept `window.opener` before — not only `_blank`.
