---
'@kraftwizard/forms-components': patch
---

Stop `styles.css` from restyling the host app.

The stylesheet shipped about 320 bare Tailwind utilities (`.hidden`, `.flex`,
`.container`, `.collapse` and more) and a `*, ::before, ::after` rule, none of
them in a cascade layer. In a Tailwind v4 app, whose own utilities are
layered, KraftWizard's `.hidden` beat the host's `md:flex` and hid its desktop
navigation, and the `--tw-*` resets cancelled the host's shadows and
translations. Bootstrap's open `.collapse.show` menus turned invisible and
`.container` widths changed.

Every utility is now scoped to the form root as `:where(.kwf-root) .x`. That
adds no specificity, so forms render exactly as before, including popups,
which portal inside the root. Tailwind's `--tw-*` defaults are declared only
inside forms, the unused `.container` class is gone, test files no longer feed
the class scan, and the `spin` and `pulse` keyframes are renamed `kwf-spin` and
`kwf-pulse`.

Utility classes from this stylesheet no longer apply outside a form, including
on the form root itself. A host that styled its own markup or `rootClassName`
with them must provide those classes from its own CSS.
