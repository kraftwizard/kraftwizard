/**
 * Every root the designer renders, standalone or inside `<FormBuilder>`.
 * The dialogs, Code panel, Preview and drag overlay render in a
 * `.kwf-builder-layer` at the end of `<body>`, not inside `.kwf-builder`,
 * and each exported panel can be mounted on its own.
 *
 * The `--tw-*` defaults at the top of src/styles/builder.css use the same
 * list; src/styles/stylesheet.test.tsx fails if the two drift.
 */
const SCOPE =
  ':where(.kwf-builder, .kwf-builder-layer, .kwf-builder-preview, .kwf-builder-palette, .kwf-builder-canvas, .kwf-builder-properties, .kwf-builder-toolbar, .kwf-builder-tree)';

/** @type {import('tailwindcss').Config} */
export default {
  // Preflight OFF. It is a global reset — it zeroes margins on <h1>, sets
  // `box-sizing: border-box` on `*`, and restyles <body>. Shipping it inside a
  // library stylesheet means `import '@kraftwizard/forms-components/styles.css'`
  // silently rewrites the consumer's entire document. Their app owns the
  // reset; we only style what we render.
  //
  // `container` is off too: a component-layer class the scope below does not
  // reach, and one the designer never uses.
  corePlugins: { preflight: false, container: false },

  // The designer's utilities apply only inside the designer: `.flex` is
  // emitted as `:where(.kwf-builder, …) .flex`. Shipped bare, they would
  // restyle the host app exactly as the component stylesheet's once did.
  // `:where()` adds no specificity, so the cascade is what it was.
  important: SCOPE,

  // Shipped source only. Tailwind turns any matching word into a utility, so
  // scanning tests shipped classes the designer never renders.
  content: ['./src/**/*.{js,ts,jsx,tsx}', '!./src/**/*.test.{ts,tsx}', '!./src/test/**'],

  theme: {
    extend: {
      colors: {
        // KraftWizard Builder specific colors
        'kwf-primary': 'var(--kwf-primary, #1976d2)',
        'kwf-primary-hover': 'var(--kwf-primary-hover, #1565c0)',
        'kwf-secondary': 'var(--kwf-secondary, #9c27b0)',
        'kwf-success': 'var(--kwf-success, #2e7d32)',
        'kwf-warning': 'var(--kwf-warning, #ed6c02)',
        'kwf-error': 'var(--kwf-error, #d32f2f)',
        'kwf-info': 'var(--kwf-info, #0288d1)',
        'kwf-background': 'var(--kwf-background, #ffffff)',
        'kwf-surface': 'var(--kwf-surface, #f5f5f5)',
        'kwf-border': 'var(--kwf-border, #e0e0e0)',
        'kwf-text': 'var(--kwf-text, #212121)',
        'kwf-text-secondary': 'var(--kwf-text-secondary, #757575)',
        'kwf-disabled': 'var(--kwf-disabled, #bdbdbd)',
        // Builder-specific colors
        'kwf-canvas': 'var(--kwf-canvas, #fafafa)',
        'kwf-drop-zone': 'var(--kwf-drop-zone, #e3f2fd)',
        'kwf-selected': 'var(--kwf-selected, #bbdefb)',
        'kwf-drag-preview': 'var(--kwf-drag-preview, rgba(25, 118, 210, 0.1))',
      },
      borderRadius: {
        kwf: 'var(--kwf-radius, 4px)',
      },
      spacing: {
        kwf: 'var(--kwf-spacing, 8px)',
        'kwf-2': 'calc(var(--kwf-spacing, 8px) * 2)',
        'kwf-3': 'calc(var(--kwf-spacing, 8px) * 3)',
        'kwf-4': 'calc(var(--kwf-spacing, 8px) * 4)',
      },
      width: {
        'kwf-palette': 'var(--kwf-palette-width, 200px)',
        'kwf-properties': 'var(--kwf-properties-width, 300px)',
      },
      fontFamily: {
        kwf: 'var(--kwf-font-family, Inter, system-ui, sans-serif)',
      },
    },
  },
  plugins: [],
};
