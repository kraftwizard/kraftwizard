import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type Rule } from 'postcss';

/**
 * Assertions about the *built* stylesheet.
 *
 * Every other test in this repo renders components in jsdom, which applies no
 * CSS at all — so a stylesheet can be completely broken and 234 component tests
 * still pass. These read `dist/styles.css` and check the two properties that
 * silently broke real rendering.
 */

const CSS_PATH = join(__dirname, '..', '..', 'dist', 'styles.css');
let css = '';

beforeAll(() => {
  if (!existsSync(CSS_PATH)) {
    throw new Error(
      `dist/styles.css is missing — run \`npm run build:css -w @kraftwizard/forms-components\` first.`
    );
  }
  css = readFileSync(CSS_PATH, 'utf8');
});

describe('cascade order', () => {
  it('emits utilities after the component rules', () => {
    // `.kwf-input` and `.pl-10` have identical specificity, so source order
    // decides. With `@tailwind utilities` at the top of globals.css, the
    // component rules won and every utility a component composed alongside
    // `kwf-input` did nothing: `<input className="kwf-input pl-10">` resolved to
    // 12px of padding, and the search field's icon sat on top of its own
    // placeholder text.
    const componentRule = css.indexOf('.kwf-input{');
    // `ps-10`: the search field's padding is logical, for right-to-left forms.
    const utilityRule = css.search(/\.ps-10\{|\.ps-10 \{/);

    expect(componentRule, '.kwf-input rule missing from the stylesheet').toBeGreaterThan(-1);
    expect(utilityRule, '.ps-10 utility missing — is the search field still using it?').toBeGreaterThan(-1);
    expect(utilityRule).toBeGreaterThan(componentRule);
  });
});

describe('preflight', () => {
  // Preflight is a global reset. Shipping it inside a library stylesheet means
  // importing the CSS silently restyles the consumer's whole document.

  it('does not reset the consumer’s headings', () => {
    // Tailwind's preflight emits `h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit}`.
    expect(css).not.toMatch(/h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6\s*\{[^}]*font-size:inherit/);
  });

  it('does not restyle the consumer’s body', () => {
    expect(css).not.toMatch(/(^|})body\s*\{/);
  });

  it('still ships our own component rules', () => {
    // A guard on the guards: if the build emitted an empty file, every
    // assertion above would pass vacuously.
    for (const rule of ['.kwf-input', '.kwf-label', '.kwf-error-message', '.kwf-field']) {
      expect(css).toContain(rule);
    }
    expect(css.length).toBeGreaterThan(10_000);
  });
});

describe('isolation from the host page', () => {
  // Every consumer imports this file into their own app. It used to ship ~320
  // bare utilities — `.hidden`, `.flex`, `.container`, `.collapse` — and a
  // `*, ::before, ::after` rule. In a Tailwind v4 app, whose utilities sit in
  // a cascade layer, the unlayered `.hidden` beat the host's `md:flex` and its
  // desktop nav disappeared; Bootstrap's open `.collapse.show` menus went
  // invisible. Adding a form broke the rest of the site.

  /** Every selector in the stylesheet, outside `@keyframes`. */
  const selectors = () => {
    const found: string[] = [];
    postcss.parse(css).walkRules((rule) => {
      if (rule.parent?.type === 'atrule' && /keyframes$/.test((rule.parent as { name: string }).name)) return;
      found.push(...rule.selectors);
    });
    return found;
  };

  /**
   * Whether a selector can only match KraftWizard's own markup: through the
   * form root (`:where(.kwf-root) …`), a KraftWizard class (`.kwf-*`), or a
   * KraftWizard attribute (`[data-kwf-*]`). A negation proves nothing —
   * `:not(.kwf-input)` matches every other element — so it is set aside.
   */
  const isScoped = (selector: string) =>
    /\.kwf-[\w-]|\[data-kwf-/.test(selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, ''));

  it('scopes every selector to KraftWizard', () => {
    const leaks = selectors().filter((selector) => !isScoped(selector));
    expect(leaks.slice(0, 20), `${leaks.length} selectors can match the host page`).toEqual([]);
  });

  it('still ships the utilities the components compose', () => {
    // A guard on the guard: scoping must not mean dropping them.
    expect(selectors()).toEqual(expect.arrayContaining([':where(.kwf-root) .ps-10', ':where(.kwf-root) .hidden']));
  });

  it('initialises the --tw-* variables its utilities read, inside the form root', () => {
    // Tailwind's transform, ring, shadow and filter utilities read variables
    // they do not set; without a default the whole declaration is invalid.
    // `@tailwind base` declared those defaults on every element of the page,
    // where they overrode a Tailwind v4 host's own shadows and translations.
    const root = postcss.parse(css);
    const defaults = new Set<string>();
    const isDefaultsRule = (rule: Rule) =>
      rule.selectors.every((s) => /^:where\(\.kwf-root\) (\*|::?before|::?after)$/.test(s));
    root.walkRules((rule) => {
      if (isDefaultsRule(rule)) rule.walkDecls(/^--tw-/, (decl) => void defaults.add(decl.prop));
    });

    const undeclared = new Set<string>();
    root.walkRules((rule: Rule) => {
      const own = new Set<string>();
      rule.walkDecls(/^--tw-/, (decl) => void own.add(decl.prop));
      rule.walkDecls((decl) => {
        // A custom property is only resolved where something reads it, so
        // `--tw-shadow-colored: … var(--tw-shadow-color)` needs no default.
        if (decl.prop.startsWith('--')) return;
        for (const [, name] of decl.value.matchAll(/var\((--tw-[\w-]+)\)/g)) {
          if (!own.has(name) && !defaults.has(name)) undeclared.add(name);
        }
      });
    });

    expect(defaults.size, 'no scoped --tw-* defaults').toBeGreaterThan(0);
    expect([...undeclared]).toEqual([]);
  });

  it('names its keyframes in its own namespace', () => {
    // Keyframe names are global: Tailwind's `spin` and `pulse` replaced any
    // host animation of the same name, whichever stylesheet loaded last.
    const names: string[] = [];
    postcss.parse(css).walkAtRules(/keyframes$/, (rule) => void names.push(rule.params));
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => !name.startsWith('kwf-'))).toEqual([]);
  });
});

describe('theme tokens', () => {
  it('resolves colours through --kwf-* custom properties', () => {
    expect(css).toContain('var(--kwf-text');
    expect(css).toContain('var(--kwf-primary');
  });

  it('emits no NaN values', () => {
    // `themed()` coerced Tailwind's `var(--tw-text-opacity)` string with
    // `Number()`, producing `color-mix(… NaN% …)` — invalid CSS, so the browser
    // dropped the declaration and 229 rules rendered with no colour.
    expect(css).not.toContain('NaN');
  });
});

describe('keyboard focus in the rich-text toolbar (FLD-08)', () => {
  it('shows an outline on the focused button', () => {
    const root = postcss.parse(css);
    let outline: string | undefined;
    root.walkRules((rule: Rule) => {
      if (!rule.selectors.includes('.kwf-richtext-toolbar-btn:focus-visible')) return;
      rule.walkDecls('outline', (decl) => {
        outline = decl.value;
      });
    });
    expect(outline).toBeDefined();
    expect(outline).not.toMatch(/^(none|0)$/);
  });
});

describe('date pickers’ clear buttons (FLD-17)', () => {
  it('sit between the value and the calendar icon', () => {
    // Padding the whole control to make room pushed the in-flow icon inwards,
    // so the button sat after the icon with a gap at the end of the field.
    const root = postcss.parse(css);
    const padded: string[] = [];
    const valueMargins: string[] = [];
    root.walkRules((rule: Rule) => {
      for (const selector of rule.selectors) {
        if (!/:has\(\+\s*\.kwf-(date|datetime|daterange)-clear\)/.test(selector)) continue;
        rule.walkDecls(/^padding/, () => void padded.push(selector));
        // The inline end: the right in a left-to-right form, the left in a right-to-left one.
        if (/-value$/.test(selector)) rule.walkDecls(/^margin-(right|inline-end)$/, () => void valueMargins.push(selector));
      }
    });
    expect(padded).toEqual([]);
    expect(valueMargins).toHaveLength(3);
  });
});

describe('contrast in the shipped rules (LAY-06)', () => {
  const rules = () => {
    const found: Array<{ selector: string; decls: Record<string, string> }> = [];
    postcss.parse(css).walkRules((rule: Rule) => {
      const decls: Record<string, string> = {};
      rule.walkDecls((decl) => {
        decls[decl.prop] = decl.value;
      });
      for (const selector of rule.selectors) found.push({ selector, decls });
    });
    return found;
  };

  it('draws every focus ring opaque', () => {
    // Rings at 20–50 % of the primary measured under 2:1 against the page.
    const faint = rules()
      .filter(({ selector, decls }) => selector.includes(':focus') && /transparent\)/.test(decls['--tw-ring-color'] ?? ''))
      .map(({ selector }) => selector);
    expect(faint).toEqual([]);
  });

  it('draws placeholders in the placeholder colour, at full opacity', () => {
    // Secondary text at 60–70 % opacity measured about 2.3:1.
    for (const selector of [
      '.kwf-input::placeholder',
      '.kwf-value-placeholder',
      '.kwf-multiselect-placeholder',
      '.kwf-richtext-editor[data-placeholder]:empty::before',
    ]) {
      // The minifier writes `::before` as `:before`.
      const same = (a: string) => a.replace('::before', ':before') === selector.replace('::before', ':before');
      const rule = rules().find((r) => same(r.selector) && r.decls.color);
      expect(rule?.decls.color, selector).toContain('--kwf-text-placeholder');
      expect(rule?.decls.opacity, selector).toBeUndefined();
    }
  });

  it('bounds inputs with the control border', () => {
    const input = rules().find((r) => r.selector === '.kwf-input' && r.decls['border-color']);
    expect(input?.decls['border-color']).toContain('--kwf-control-border');
  });
});

describe('menus (LAY-20)', () => {
  it('leave positioning to Radix', () => {
    // An absolute dropdown inside Radix's wrapper measured 0×0, so the menu
    // could not flip at the viewport edge.
    const root = postcss.parse(css);
    const positioned: string[] = [];
    root.walkRules((rule: Rule) => {
      if (!rule.selectors.some((s) => /^\.kwf-menu-(dropdown|submenu|top|bottom|left|right)$/.test(s))) return;
      rule.walkDecls(/^(position|top|bottom|left|right|inset.*)$/, (decl) => void positioned.push(`${rule.selector} ${decl.prop}`));
    });
    expect(positioned).toEqual([]);
  });
});

describe('a cell’s vertical alignment (LAY-24)', () => {
  it('works in a grid', () => {
    // `vertical-align` applies to table cells, not grid items.
    const root = postcss.parse(css);
    const justify: Record<string, string> = {};
    root.walkRules(/^\.kwf-cell-valign-/, (rule: Rule) => {
      rule.walkDecls('justify-content', (decl) => void (justify[rule.selector] = decl.value));
    });
    expect(justify).toEqual({
      '.kwf-cell-valign-top': 'flex-start',
      '.kwf-cell-valign-middle': 'center',
      '.kwf-cell-valign-bottom': 'flex-end',
    });
  });
});

describe('motion, print and missing utilities (LAY-26)', () => {
  const atRule = (params: string) => {
    let found = '';
    postcss.parse(css).walkAtRules('media', (rule) => {
      if (rule.params.replace(/\s+/g, '') === params) found += rule.toString();
    });
    return found;
  };

  it('stops motion for people who ask for less', () => {
    expect(atRule('(prefers-reduced-motion:reduce)')).toMatch(/animation-duration:\s*0?\.01ms\s*!important/);
  });

  it('prints without shadows or dead controls', () => {
    const print = atRule('print');
    expect(print).toMatch(/box-shadow:\s*none\s*!important/);
    expect(print).toContain('.kwf-alert-dismiss');
  });

  it('pulses a skeleton a few times, not forever', () => {
    const root = postcss.parse(css);
    let count = '';
    root.walkRules('.kwf-placeholder-animated', (rule: Rule) => rule.walkDecls('animation-iteration-count', (d) => void (count = d.value)));
    expect(count).toBe('2');
  });

  it('ships the panel’s shadow', () => {
    expect(css).toMatch(/\.shadow-kwf-sm\s*\{/);
  });
});
