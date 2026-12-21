# @kraftwizard/forms-themes

Five prebuilt CSS themes for
[KraftWizard Forms](https://forms.kraftwizard.com).

MIT licensed.

```bash
npm install @kraftwizard/forms-themes
```

## Usage

Import a theme after the component styles:

```ts
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-themes/dark.css';
```

| Theme | Import |
|---|---|
| Default | `@kraftwizard/forms-themes/default.css` |
| Dark | `@kraftwizard/forms-themes/dark.css` |
| Material | `@kraftwizard/forms-themes/material.css` |
| Bootstrap | `@kraftwizard/forms-themes/bootstrap.css` |
| Compact | `@kraftwizard/forms-themes/compact.css` |

## Scoping

Themes are scoped to `[data-kwf-theme="<name>"]`, not `:root`, so two forms on
one page can use different themes and a theme can apply to a subtree:

```tsx
<KraftForm schema={a} theme="dark" />
<KraftForm schema={b} theme="material" />
```

`KraftFormProvider` stamps the attribute on its root element. Import every theme
you intend to switch between.

A theme's rules for inputs, buttons and labels are scoped the same way, so
importing `bootstrap.css` does not change a material form, and `dark.css`
restyles inputs only where its palette applies (the dark theme, a dark
`colorScheme`, or the OS's dark mode). `default.css` styles every form: it is
the base the other themes adjust.

## Light and dark

Themes follow the OS via `prefers-color-scheme` unless you say otherwise:

```tsx
<KraftForm schema={schema} colorScheme="light" />
```

## Custom themes

A theme is a set of `--kwf-*` custom properties. There is no build step:

```css
[data-kwf-theme='brand'] {
  --kwf-primary: #6d28d9;
  --kwf-primary-hover: #5b21b6;
  --kwf-background: #ffffff;
  --kwf-surface: #faf5ff;
  --kwf-border: #e9d5ff; /* dividers and cards */
  --kwf-control-border: #8b5cf6; /* inputs, checkboxes, switches */
  --kwf-text: #1e1b4b;
  --kwf-text-secondary: #6b7280;
  --kwf-text-placeholder: #6b7280;
  --kwf-error: #dc2626; /* invalid borders */
  --kwf-error-text: #b91c1c; /* error messages */
  --kwf-radius: 10px;
  --kwf-spacing: 8px;
  --kwf-font-family: 'Inter', system-ui, sans-serif;
}
```

```tsx
<KraftForm schema={schema} theme="brand" />
```

Or pass tokens inline, which is what the designer's theme editor emits:

```tsx
<KraftForm schema={schema} theme={{ primary: '#6d28d9', radius: '10px' }} />
```

The `--kwf-*` token names are public API and follow semver.

### Contrast

The shipped themes meet WCAG AA in light and dark: text 4.5:1, and control
boundaries and focus rings 3:1 — a test computes every pairing from the
token tables. Keep a custom theme to the same ratios, chiefly:

- `--kwf-control-border` — the edge of an input, select, checkbox or switch,
  3:1 against the background. `--kwf-border` is for dividers and cards.
- `--kwf-text-placeholder` — placeholder text, 4.5:1.
- `--kwf-success-text`, `--kwf-warning-text`, `--kwf-error-text`,
  `--kwf-info-text` — text in a status colour (alerts, error messages), 4.5:1
  on the background and on the status colour's tint. The status colours
  themselves are for borders and fills; a theme that leaves the `-text`
  tokens out draws text in them, as before.

## Programmatic access

```ts
import { themes, themeNames } from '@kraftwizard/forms-themes';

themeNames; // ['default', 'dark', 'material', 'bootstrap', 'compact']
```

## License

MIT
