/**
 * KraftWizard Themes
 *
 * The stylesheets are the package; this exists so a theme can be referenced by
 * name in typed code — a theme switcher, a settings form, a Storybook control —
 * without hardcoding strings that drift when a theme is renamed.
 */

/** Import specifier for each shipped theme, keyed by name. */
export const themes = {
  default: '@kraftwizard/forms-themes/default.css',
  dark: '@kraftwizard/forms-themes/dark.css',
  material: '@kraftwizard/forms-themes/material.css',
  bootstrap: '@kraftwizard/forms-themes/bootstrap.css',
  compact: '@kraftwizard/forms-themes/compact.css',
} as const;

/**
 * Name of a shipped theme.
 *
 * This is also the value of the `data-kwf-theme` attribute the provider stamps,
 * and what `<KraftForm theme="…" />` accepts.
 */
export type ThemeName = keyof typeof themes;

/** Every shipped theme name. */
export const themeNames = Object.keys(themes) as ThemeName[];

export default themes;
