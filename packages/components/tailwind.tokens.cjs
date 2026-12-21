/**
 * KraftWizard's Tailwind theme — the single definition of the `kwf-*` tokens.
 *
 * Loaded by this package's own stylesheet build and by any app that compiles
 * the library's *source* stylesheet with its own Tailwind (the demo does, via
 * `transpilePackages`). The demo used to keep a hand-copied list; when a token
 * was added here the copy fell behind, and `@apply bg-kwf-primary-solid` failed
 * the demo's production build. Extend from this instead of copying it.
 *
 * CommonJS so both this package's ESM config and a CommonJS consumer config
 * can load it.
 */

/**
 * Build a colour token that keeps CSS-variable theming while still supporting
 * Tailwind's opacity modifier (e.g. `bg-kwf-primary/10`).
 *
 * Tailwind can only inject an alpha into a value that has a slot for it. A
 * plain `var(--x, #fff)` has none, so `@apply bg-kwf-primary/10` fails with
 * "class does not exist". `color-mix` gives us the blend without needing the
 * variables to be RGB triplets.
 */
const themed = (variable, fallback) => ({ opacityValue }) => {
  const color = `var(${variable}, ${fallback})`;

  // Tailwind calls this twice with different shapes. For a plain utility like
  // `text-kwf-text` it passes the *string* `var(--tw-text-opacity)`; only when
  // an opacity modifier was written (`bg-kwf-primary/10`) does it pass a number.
  // Coercing the string gave `color-mix(... NaN% ...)` — invalid CSS, so the
  // browser dropped the whole declaration and 229 rules rendered with no
  // colour at all.
  const alpha = Number(opacityValue);
  if (!Number.isFinite(alpha) || alpha === 1) return color;

  return `color-mix(in srgb, ${color} ${alpha * 100}%, transparent)`;
};

/** Spread into `theme.extend`. */
const kwfTheme = {
  colors: {
    // KraftWizard theme colors (CSS variables for theming)
    'kwf-primary': themed('--kwf-primary', '#1976d2'),
    'kwf-primary-hover': themed('--kwf-primary-hover', '#1565c0'),
    // Filled surfaces (buttons, selected steps, highlighted options) and the
    // text drawn on them. Separate from `kwf-primary` because one colour
    // cannot serve both jobs in a dark theme: a violet light enough to
    // read as an accent on a dark page is too light to carry white text
    // (#977DFF under white is 3.1:1). Both fall back to the accent so a
    // theme that defines only `--kwf-primary` keeps working.
    'kwf-primary-solid': themed('--kwf-primary-solid', 'var(--kwf-primary, #1976d2)'),
    'kwf-primary-solid-hover': themed(
      '--kwf-primary-solid-hover',
      'var(--kwf-primary-hover, #1565c0)'
    ),
    'kwf-on-primary': themed('--kwf-on-primary', '#ffffff'),
    'kwf-secondary': themed('--kwf-secondary', '#9c27b0'),
    // Fills that carry white text (the secondary and danger buttons), like
    // `kwf-primary-solid`: a status or accent colour light enough to read on a
    // dark page is too light under white text. They fall back to the colour.
    'kwf-secondary-solid': themed('--kwf-secondary-solid', 'var(--kwf-secondary, #9c27b0)'),
    'kwf-error-solid': themed('--kwf-error-solid', 'var(--kwf-error, #d32f2f)'),
    'kwf-success': themed('--kwf-success', '#2e7d32'),
    'kwf-warning': themed('--kwf-warning', '#ed6c02'),
    'kwf-error': themed('--kwf-error', '#d32f2f'),
    'kwf-info': themed('--kwf-info', '#0288d1'),
    // Text in a status colour, on the page or on that colour's tint (alerts,
    // error messages): 4.5:1 on both. The status colours themselves are for
    // borders and fills, and several are too light for text — alert text on
    // its tint measured 1.6–4.5:1. A theme that sets only the status colour
    // keeps drawing text in it, as before.
    'kwf-success-text': themed('--kwf-success-text', 'var(--kwf-success, #2d7b31)'),
    'kwf-warning-text': themed('--kwf-warning-text', 'var(--kwf-warning, #b25102)'),
    'kwf-error-text': themed('--kwf-error-text', 'var(--kwf-error, #c82d2d)'),
    'kwf-info-text': themed('--kwf-info-text', 'var(--kwf-info, #0272b0)'),
    'kwf-background': themed('--kwf-background', '#ffffff'),
    'kwf-surface': themed('--kwf-surface', '#f5f5f5'),
    'kwf-border': themed('--kwf-border', '#e0e0e0'),
    // The boundary of a control (input, select, checkbox, switch track): 3:1
    // against the page, which `kwf-border` (dividers, cards) is not — inputs
    // drawn with it measured 1.3:1.
    'kwf-control-border': themed('--kwf-control-border', '#8a8a8a'),
    'kwf-text': themed('--kwf-text', '#212121'),
    'kwf-text-secondary': themed('--kwf-text-secondary', '#6f6f6f'),
    // Placeholder text is text: 4.5:1, not secondary text at 60 % opacity
    // (2.3:1).
    'kwf-text-placeholder': themed('--kwf-text-placeholder', 'var(--kwf-text-secondary, #6f6f6f)'),
    'kwf-disabled': themed('--kwf-disabled', '#bdbdbd'),
    // `kwf-disabled` is a *surface* colour. Using it for text (as the wizard
    // did) drew labels in the background colour — 1.07:1, invisible.
    'kwf-text-disabled': themed('--kwf-text-disabled', '#9e9e9e'),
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
  fontFamily: {
    kwf: 'var(--kwf-font-family, Inter, system-ui, sans-serif)',
  },
  fontSize: {
    'kwf-xs': themed('--kwf-font-size-xs', '0.75rem'),
    'kwf-sm': themed('--kwf-font-size-sm', '0.875rem'),
    'kwf-base': themed('--kwf-font-size-base', '1rem'),
    'kwf-lg': themed('--kwf-font-size-lg', '1.125rem'),
    'kwf-xl': themed('--kwf-font-size-xl', '1.25rem'),
  },
  boxShadow: {
    kwf: 'var(--kwf-shadow, 0 2px 4px rgba(0, 0, 0, 0.1))',
    'kwf-lg': 'var(--kwf-shadow-lg, 0 4px 8px rgba(0, 0, 0, 0.15))',
    // The panel's shadow: the themes define it, but with no utility for it
    // `shadow-kwf-sm` drew nothing.
    'kwf-sm': 'var(--kwf-shadow-sm, 0 1px 2px rgba(0, 0, 0, 0.05))',
  },
};

module.exports = { themed, kwfTheme };
