---
'@kraftwizard/forms-builder': patch
---

Ship the utilities the designer uses in `@kraftwizard/forms-builder/styles.css`.

The stylesheet was built from a file with no `@tailwind` directive, so it held
none of the Tailwind utilities the designer's markup relies on. It looked right
only in the demo, whose own Tailwind build scans this package. A customer who
imported the stylesheet as documented got a Preview that rendered inline below
the designer with no overlay or backdrop, a Code panel that pushed the canvas
down, and unstyled template, theme and rules panels.

The utilities are now built into the stylesheet and scoped to the designer's
own roots (`.kwf-builder` and each exported panel), so they cannot restyle the
host page. The Preview overlay, which renders beside `.kwf-builder` rather than
inside it, has its own `.kwf-builder-preview` rule. Its frame now falls back to
the default colours when no theme stylesheet defines the `--kwf-*` tokens,
instead of turning transparent over the dark backdrop.
