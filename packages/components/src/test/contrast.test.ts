import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createElement } from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import postcss, { type Rule } from 'postcss';
import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * Colour contrast, computed from the token tables (LAY-06).
 *
 * Every pairing below is read from the shipped themes and from the
 * fallbacks the components use when no theme is loaded, and must meet WCAG
 * AA: 4.5:1 for text (1.4.3) and 3:1 for the boundary of a control or a
 * focus indicator (1.4.11). Before, alert text on its tint measured
 * 1.6–4.5:1, placeholders about 2.3:1, input borders 1.3:1 and the 30–40 %
 * focus rings under 2:1.
 *
 * jsdom applies no CSS, so no rendered test could see any of this.
 */

const require = createRequire(import.meta.url);
const { kwfTheme } = require('../../tailwind.tokens.cjs') as {
  kwfTheme: { colors: Record<string, (args: { opacityValue?: unknown }) => string> };
};
const THEMES_DIR = join(__dirname, '..', '..', '..', 'themes', 'src');

type Tokens = Record<string, string>;
type RGBA = [number, number, number, number];

// ------------------------------------------------------------------ tokens

/**
 * What the components draw each `kwf-*` colour with: `var(--kwf-x, fallback)`.
 * A theme defines the variable; with no theme the fallback is used.
 */
const COLOURS: Tokens = Object.fromEntries(
  Object.entries(kwfTheme.colors).map(([name, make]) => [`--${name}`, make({ opacityValue: 1 })])
);

/** The custom properties each rule of a theme file sets, with its media query. */
function blocks(file: string) {
  const found: Array<{ selector: string; media?: string; tokens: Tokens }> = [];
  postcss.parse(readFileSync(join(THEMES_DIR, file), 'utf8')).walkRules((rule) => {
    const tokens: Tokens = {};
    rule.walkDecls(/^--kwf-/, (decl) => {
      tokens[decl.prop] = decl.value;
    });
    if (!Object.keys(tokens).length) return;
    const parent = rule.parent as { type: string; params?: string };
    found.push({ selector: rule.selector, media: parent.type === 'atrule' ? parent.params : undefined, tokens });
  });
  return found;
}

const merged = (file: string, keep: (block: ReturnType<typeof blocks>[number]) => boolean): Tokens =>
  Object.assign({}, ...blocks(file).filter(keep).map((block) => block.tokens));

const defaultTokens = merged('default.css', (b) => b.selector.includes(':root'));
const theme = (name: string) => merged(`${name}.css`, (b) => b.selector === `[data-kwf-theme='${name}']` && !b.media);
const osDark = merged('dark.css', (b) => Boolean(b.media?.includes('prefers-color-scheme: dark')));
const explicitDark = merged('dark.css', (b) => b.selector === "[data-kwf-theme][data-kwf-color-scheme='dark']");

/**
 * Every token table a form can end up with: no theme stylesheet at all;
 * each theme on its own and on top of default.css (whose `:root` block
 * fills in what a theme leaves out); and each light theme with dark.css's
 * automatic dark mode applied over it.
 */
function contexts(): Record<string, Tokens> {
  const all: Record<string, Tokens> = { 'no theme': {}, default: { ...defaultTokens } };
  for (const name of ['dark', 'bootstrap', 'material', 'compact']) {
    all[name] = theme(name);
    all[`${name} + default.css`] = { ...defaultTokens, ...theme(name) };
  }
  for (const name of ['default', 'bootstrap', 'material', 'compact']) {
    all[`${name} in OS dark mode`] = { ...all[name === 'default' ? 'default' : `${name} + default.css`], ...osDark };
  }
  return all;
}

// ------------------------------------------------------------------ colour

function resolve(value: string, tokens: Tokens, depth = 0): RGBA {
  if (depth > 10) throw new Error(`token cycle at ${value}`);
  const v = value.trim();
  const variable = /^var\((--[\w-]+)(?:,\s*(.+))?\)$/.exec(v);
  if (variable) {
    const [, name, fallback] = variable;
    if (tokens[name] !== undefined) return resolve(tokens[name], tokens, depth + 1);
    if (fallback) return resolve(fallback, tokens, depth + 1);
    throw new Error(`${name} is not defined`);
  }
  if (v === 'black') return [0, 0, 0, 1];
  if (v === 'white') return [255, 255, 255, 1];
  if (v.startsWith('#')) {
    const hex = v.length === 4 ? v.replace(/#(.)(.)(.)/, '#$1$1$2$2$3$3') : v;
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(1) as RGBA;
  }
  const rgb = /^rgba?\(([^)]+)\)$/.exec(v);
  if (rgb) {
    const [r, g, b, a = 1] = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [r, g, b, a];
  }
  const mix = /^color-mix\(in srgb,\s*(.+?)\s+(\d+(?:\.\d+)?)%,\s*(.+)\)$/.exec(v);
  if (mix) {
    const [a, b] = [resolve(mix[1], tokens, depth + 1), resolve(mix[3], tokens, depth + 1)];
    const t = Number(mix[2]) / 100;
    return [0, 1, 2].map((i) => a[i] * t + b[i] * (1 - t)).concat(1) as RGBA;
  }
  throw new Error(`cannot read colour "${v}"`);
}

/** `color` painted over the opaque `under`. */
const over = (color: RGBA, under: RGBA): RGBA =>
  [0, 1, 2].map((i) => color[i] * color[3] + under[i] * (1 - color[3])).concat(1) as RGBA;

const luminance = ([r, g, b]: RGBA) => {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};

const ratio = (a: RGBA, b: RGBA) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// ------------------------------------------------------------------ checks

const TEXT = 4.5;
const NON_TEXT = 3;
const STATUSES = ['success', 'warning', 'error', 'info'] as const;

/** Each pairing in one token table that falls short, as "what on what: ratio < minimum". */
function shortfalls(tokens: Tokens): string[] {
  const color = (name: string) => resolve(COLOURS[name] ?? `var(${name})`, tokens);
  const background = color('--kwf-background');
  const surface = over(color('--kwf-surface'), background);
  const opaque = (name: string, under = background) => over(color(name), under);
  const tint = (name: string) => over([...color(name).slice(0, 3), 0.1] as RGBA, background);

  const pairs: Array<[string, RGBA, RGBA, number]> = [
    ['text on background', opaque('--kwf-text'), background, TEXT],
    ['secondary text on background', opaque('--kwf-text-secondary'), background, TEXT],
    ['secondary text on surface', opaque('--kwf-text-secondary', surface), surface, TEXT],
    ['placeholder on background', opaque('--kwf-text-placeholder'), background, TEXT],
    ['placeholder on surface', opaque('--kwf-text-placeholder', surface), surface, TEXT],
    ['control border on background', opaque('--kwf-control-border'), background, NON_TEXT],
    ['control border on surface', opaque('--kwf-control-border', surface), surface, NON_TEXT],
    ['focus ring (primary) on background', opaque('--kwf-primary'), background, NON_TEXT],
    ['invalid border (error) on background', opaque('--kwf-error'), background, NON_TEXT],
    ['button text on the primary fill', opaque('--kwf-on-primary'), opaque('--kwf-primary-solid'), TEXT],
    ['button text on the secondary fill', opaque('--kwf-on-primary'), opaque('--kwf-secondary-solid'), TEXT],
    ['button text on the danger fill', opaque('--kwf-on-primary'), opaque('--kwf-error-solid'), TEXT],
    // Outline buttons and the active tab write in the primary colour.
    ['primary as text on background', opaque('--kwf-primary'), background, TEXT],
  ];
  // Only the themes' own `.kwf-input:focus` rules read this one.
  if (tokens['--kwf-border-focus']) {
    pairs.push(['focused border on background', opaque('--kwf-border-focus'), background, NON_TEXT]);
  }
  for (const status of STATUSES) {
    pairs.push(
      [`${status} text on background`, opaque(`--kwf-${status}-text`), background, TEXT],
      [`${status} text on its tint`, opaque(`--kwf-${status}-text`), tint(`--kwf-${status}`), TEXT]
    );
  }
  return pairs
    .map(([what, fg, bg, min]) => [what, ratio(fg, bg), min] as const)
    .filter(([, measured, min]) => measured < min)
    .map(([what, measured, min]) => `${what}: ${measured.toFixed(2)} < ${min}`);
}

describe('theme contrast (LAY-06)', () => {
  it.each(Object.entries(contexts()))('%s meets WCAG AA', (_, tokens) => {
    expect(shortfalls(tokens)).toEqual([]);
  });

  it('applies the same palette for an explicit dark scheme as for the OS one', () => {
    expect(explicitDark).toEqual(osDark);
  });

  it('measures what it claims to', () => {
    // A guard on the guard: black on white is 21:1, mid-grey on white fails.
    expect(ratio(resolve('#000', {}), resolve('#fff', {}))).toBeCloseTo(21, 5);
    expect(shortfalls({ ...contexts().default, '--kwf-text-placeholder': '#bdbdbd' })).toEqual([
      'placeholder on background: 1.88 < 4.5',
      'placeholder on surface: 1.72 < 4.5',
    ]);
  });
});

describe("the themes' own rules (LAY-06)", () => {
  // Each theme file also styles inputs, error text and buttons directly, and
  // whichever stylesheet loads last wins, so these must use the same tokens.
  const FILES = ['default.css', 'dark.css', 'bootstrap.css', 'material.css', 'compact.css'];
  const rules = (file: string) => {
    const found: Array<{ selectors: string[]; decls: Array<[string, string]>; media?: string }> = [];
    postcss.parse(readFileSync(join(THEMES_DIR, file), 'utf8')).walkRules((rule: Rule) => {
      const decls: Array<[string, string]> = [];
      rule.walkDecls((decl) => void decls.push([decl.prop, decl.value]));
      const parent = rule.parent as { type: string; params?: string };
      found.push({ selectors: rule.selectors, decls, media: parent.type === 'atrule' ? parent.params : undefined });
    });
    return found;
  };
  /** Whether `selector` targets `target`, scoped to a theme or not. */
  const targets = (selector: string, target: string) => selector === target || selector.endsWith(` ${target}`);

  it.each(FILES)('%s bounds inputs with the control border and writes errors in error text', (file) => {
    const wrong: string[] = [];
    for (const { selectors, decls } of rules(file)) {
      for (const [prop, value] of decls) {
        if (selectors.some((sel) => targets(sel, '.kwf-input')) && /^border(-bottom|-color)?$/.test(prop) && !/--kwf-control-border|^none$/.test(value)) {
          wrong.push(`.kwf-input ${prop}: ${value}`);
        }
        const errorText = selectors.some((sel) => targets(sel, '.kwf-error-message') || targets(sel, '.kwf-label-required::after'));
        if (errorText && prop === 'color' && !value.includes('--kwf-error-text')) wrong.push(`${selectors} color: ${value}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each(FILES)('%s draws focus around buttons in a solid colour', (file) => {
    // An input's focus border (a token checked above) is its indicator; for
    // anything else the ring is. The pale glows measured 1.1–2:1.
    const faint: string[] = [];
    for (const { selectors, decls } of rules(file)) {
      if (!selectors.some((sel) => sel.includes(':focus') && !sel.includes('kwf-input'))) continue;
      for (const [prop, value] of decls) {
        const translucent = /rgba\([^)]*,\s*0?\.\d+\s*\)|--kwf-(primary|error)-light/.test(value);
        if (/^(box-shadow|outline(-color)?)$/.test(prop) && translucent) faint.push(`${selectors} ${prop}: ${value}`);
      }
    }
    expect(faint).toEqual([]);
  });
});

describe('alerts (LAY-06)', () => {
  afterEach(cleanup);

  it.each(['info', 'success', 'warning', 'error'])('write %s text in its text colour, at full opacity', (alertType) => {
    registerAllComponents();
    render(
      createElement(KraftForm, {
        schema: {
          id: 'a',
          version: '1',
          fields: [{ id: 'n', type: 'alert', props: { alertType: alertType as 'info', label: 'Heads up', content: 'Check the dates.', dismissible: true } }],
        },
      })
    );
    // Info and success alerts are polite status messages since LAY-22.
    const alert = document.querySelector('.kwf-alert')!;
    expect(screen.getByText('Check the dates.').parentElement!.className).toContain(`text-kwf-${alertType}-text`);
    expect(alert.innerHTML).not.toMatch(/\bopacity-\d/);
  });
});

describe('filled buttons', () => {
  // White text sat on the raw secondary and error colours: 3.3:1 and 3.7:1
  // in material, 2.4:1 and 3.7:1 in dark. Like the primary button they now
  // use fills chosen for white text, and darken rather than fade on hover.
  afterEach(cleanup);

  it.each([
    ['secondary', 'bg-kwf-secondary-solid'],
    ['danger', 'bg-kwf-error-solid'],
  ])('%s uses its solid fill', (variant, fill) => {
    registerAllComponents();
    render(
      createElement(KraftForm, {
        schema: { id: 'b', version: '1', fields: [{ id: 'go', type: 'button', props: { label: 'Go', variant } }] },
      })
    );
    const classes = screen.getByRole('button', { name: 'Go' }).className.split(/\s+/);
    expect(classes).toContain(fill);
    expect(classes).toContain('hover:brightness-90');
    expect(classes.some((name) => /^hover:bg-kwf-(secondary|error)\/\d+$/.test(name))).toBe(false);
  });
});

describe('theme stylesheets', () => {
  // Their component rules were unscoped, so a page that imported several
  // themes styled every form with all of them: bootstrap's focus glow on a
  // material form, and dark.css greying every input even in light mode.
  // default.css is the base every theme builds on and stays unscoped.
  const ownRules = (file: string) => {
    const found: Array<{ selector: string; media?: string }> = [];
    postcss.parse(readFileSync(join(THEMES_DIR, file), 'utf8')).walkRules((rule: Rule) => {
      const parent = rule.parent as { type: string; params?: string };
      for (const selector of rule.selectors) {
        if (/\.kwf-/.test(selector)) found.push({ selector, media: parent.type === 'atrule' ? parent.params : undefined });
      }
    });
    return found;
  };

  it.each(['bootstrap', 'material', 'compact'])('%s styles only its own forms', (name) => {
    const leaks = ownRules(`${name}.css`).filter(({ selector }) => !selector.startsWith(`[data-kwf-theme='${name}'] `));
    expect(leaks).toEqual([]);
  });

  it('dark styles only forms in a dark palette', () => {
    const dark = ({ selector, media }: { selector: string; media?: string }) =>
      selector.startsWith("[data-kwf-theme='dark']:not([data-kwf-color-scheme='light']) ") ||
      selector.startsWith("[data-kwf-theme][data-kwf-color-scheme='dark'] ") ||
      (Boolean(media?.includes('prefers-color-scheme: dark')) &&
        selector.startsWith("[data-kwf-theme]:not([data-kwf-color-scheme='light']) "));
    const rules = ownRules('dark.css');
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((rule) => !dark(rule))).toEqual([]);
  });
});
