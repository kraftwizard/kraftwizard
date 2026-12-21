# @kraftwizard/forms-themes API reference

KraftWizard Themes - Premium CSS themes for KraftWizard

Every export of every entry point, with its declaration and documentation,
generated from the published types by `npm run api:docs -- --update`. Not
published: it lives beside the packages, and CI checks it is current.

- [`@kraftwizard/forms-themes`](#kraftwizardforms-themes)

## `@kraftwizard/forms-themes`

### default

*const*

Import specifier for each shipped theme, keyed by name.

```ts
const default: {
    readonly default: "@kraftwizard/forms-themes/default.css";
    readonly dark: "@kraftwizard/forms-themes/dark.css";
    readonly material: "@kraftwizard/forms-themes/material.css";
    readonly bootstrap: "@kraftwizard/forms-themes/bootstrap.css";
    readonly compact: "@kraftwizard/forms-themes/compact.css";
};
```

### ThemeName

*type*

Name of a shipped theme.

This is also the value of the `data-kwf-theme` attribute the provider stamps,
and what `<KraftForm theme="…" />` accepts.

```ts
type ThemeName = keyof typeof themes;
```

### themeNames

*const*

Every shipped theme name.

```ts
const themeNames: ThemeName[];
```

### themes

*const*

Import specifier for each shipped theme, keyed by name.

```ts
const themes: {
    readonly default: "@kraftwizard/forms-themes/default.css";
    readonly dark: "@kraftwizard/forms-themes/dark.css";
    readonly material: "@kraftwizard/forms-themes/material.css";
    readonly bootstrap: "@kraftwizard/forms-themes/bootstrap.css";
    readonly compact: "@kraftwizard/forms-themes/compact.css";
};
```
