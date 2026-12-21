`@kraftwizard/forms-themes` holds the stylesheets for KraftWizard forms: `default.css` as the base for every form, plus bootstrap, material, compact and dark themes, all driven by `--kwf-*` tokens. This first release meets WCAG AA contrast in every theme, light and dark.

**Highlights**

- WCAG AA contrast throughout, with new tokens `--kwf-control-border`, `--kwf-text-placeholder` and `--kwf-success-text`, `--kwf-warning-text`, `--kwf-error-text` and `--kwf-info-text`.
- Filled-control tokens `--kwf-primary-solid`, `--kwf-primary-solid-hover`, `--kwf-on-primary`, `--kwf-secondary-solid` and `--kwf-error-solid` keep white text readable, and each falls back to its colour, so a theme that sets only `--kwf-primary` still works.
- Several themes can share a page: each theme's rules are scoped to `[data-kwf-theme="<name>"]`, so they no longer leak into other forms and override the base whatever the load order.
- Focus rings are drawn in the solid primary colour instead of a pale glow.

**Upgrading:** this is the first published release, so there is nothing to migrate. If you tried a preview build, the details below include a migration note for each change that affects it.

The full list of changes follows.
