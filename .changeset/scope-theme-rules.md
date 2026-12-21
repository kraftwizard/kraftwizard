---
'@kraftwizard/forms-themes': patch
---

Theme stylesheets style only their own forms.

The bootstrap, material, compact and dark stylesheets carried unscoped rules
for `.kwf-input`, `.kwf-button`, `.kwf-field` and `.kwf-label`, so a page that
imported several themes applied them all to every form — bootstrap's focus
glow on a material form, material's underlined inputs on a bootstrap one — and
importing `dark.css` turned every input grey, in light mode too. Each theme's
rules are now scoped to `[data-kwf-theme="<name>"]` (dark's to wherever its
palette applies), and so also override the base reliably whatever order the
stylesheets load in. `default.css` remains the base for every form.
