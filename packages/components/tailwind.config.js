import tokens from './tailwind.tokens.cjs';

/** @type {import('tailwindcss').Config} */
export default {
  // Preflight OFF. It is a global reset — it zeroes margins on <h1>, sets
  // `box-sizing: border-box` on `*`, and restyles <body>. Shipping it inside a
  // library stylesheet means `import '@kraftwizard/forms-components/styles.css'`
  // silently rewrites the consumer's entire document. Their app owns the
  // reset; we only style what we render.
  //
  // `container` is off too: it is a component-layer class the `important`
  // scope below does not reach, nothing here uses it, and the word appearing
  // in source was enough to ship a bare `.container` that resized the host's.
  corePlugins: { preflight: false, container: false },

  // Every utility applies only inside a form: `.hidden` is emitted as
  // `:where(.kwf-root) .hidden`. Bare utilities restyled the consumer's own
  // page — KraftWizard's unlayered `.hidden` beat a Tailwind v4 host's `md:flex`,
  // and `.collapse` hid Bootstrap's open menus.
  //
  // `:where()` adds no specificity, so a utility still overrides a component
  // rule exactly as it did before. Popups portal into a node inside the form
  // root (see `usePortalContainer`), so they are covered too.
  important: ':where(.kwf-root)',

  // Shipped source only. Tailwind turns any matching word into a utility, so
  // scanning tests shipped classes no component uses.
  content: ['./src/**/*.{js,ts,jsx,tsx}', '!./src/**/*.test.{ts,tsx}', '!./src/test/**'],

  theme: {
    // The `kwf-*` tokens live in their own module so the demo (and anyone
    // compiling the source stylesheet) extends the same definition.
    extend: {
      ...tokens.kwfTheme,
      // Keyframe names are global and `important` does not scope them.
      // Tailwind's own `spin` and `pulse` replaced a host animation of the
      // same name whenever this stylesheet loaded last.
      animation: {
        spin: 'kwf-spin 1s linear infinite',
        pulse: 'kwf-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        'kwf-spin': { to: { transform: 'rotate(360deg)' } },
        'kwf-pulse': { '50%': { opacity: '.5' } },
      },
    },
  },
  plugins: [],
};
