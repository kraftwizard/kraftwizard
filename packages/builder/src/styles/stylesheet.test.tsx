// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type Rule } from 'postcss';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import { registerAllComponents, builtInDescriptors } from '@kraftwizard/forms-components';
import useBuilderStore from '../store';
import { FormBuilder } from '../FormBuilder';

/**
 * Assertions about the *built* stylesheets a customer imports.
 *
 * `@kraftwizard/forms-builder/styles.css` used to contain none of the Tailwind
 * utilities the designer's markup uses — `build:css` ran Tailwind over a file
 * with no `@tailwind` directive. The demo looked fine only because its own
 * Tailwind build scans this package's source; a customer who imported the
 * stylesheet as documented got a Preview that rendered inline below the
 * designer, with no overlay and no backdrop, and a Code panel that pushed the
 * canvas down.
 */

const read = (path: string, build: string) => {
  if (!existsSync(path)) throw new Error(`${path} is missing — run \`${build}\` first.`);
  return readFileSync(path, 'utf8');
};

let builderCss = '';
let shippedCss: string[] = [];

beforeAll(() => {
  builderCss = read(join(__dirname, '..', '..', 'dist', 'styles.css'), 'npm run build:css -w @kraftwizard/forms-builder');
  const componentsCss = read(
    join(__dirname, '..', '..', '..', 'components', 'dist', 'styles.css'),
    'npm run build:css -w @kraftwizard/forms-components'
  );
  // What a customer imports: both, as the README says.
  shippedCss = [componentsCss, builderCss];
  registerAllComponents();
});

/** The class names a selector names, unescaped (`.md\:p-8` → `md:p-8`). */
const classesIn = (selector: string) =>
  [...selector.matchAll(/\.((?:\\.|[\w-])+)/g)].map(([, name]) => name.replace(/\\(.)/g, '$1'));

/**
 * Split a scoped selector, `:where(SCOPE) REST`, into its scope and the rest.
 * `undefined` for anything else, including an ordinary rule that merely starts
 * with `:where(` (`:where(fieldset.kwf-properties-list) > legend`).
 */
function splitScope(selector: string): { scope: string; rest: string } | undefined {
  if (!selector.startsWith(':where(')) return undefined;
  let depth = 0;
  for (let i = ':where'.length; i < selector.length; i++) {
    if (selector[i] === '(') depth++;
    else if (selector[i] === ')' && --depth === 0) {
      const rest = selector.slice(i + 1);
      return rest.startsWith(' ') ? { scope: selector.slice(':where('.length, i), rest } : undefined;
    }
  }
  return undefined;
}

describe('the designer’s markup is styled by the stylesheets it ships', () => {
  /**
   * For each utility class: the scopes it is emitted under. A class that also
   * appears in an ordinary rule (`.kwf-builder-nav-item.active`) is a modifier,
   * styled wherever its rule matches.
   */
  function indexStylesheets() {
    const scopes = new Map<string, Set<string>>();
    const modifiers = new Set<string>();
    for (const css of shippedCss) {
      postcss.parse(css).walkRules((rule: Rule) => {
        if (rule.parent?.type === 'atrule' && /keyframes$/.test((rule.parent as { name: string }).name)) return;
        for (const selector of rule.selectors) {
          const scoped = splitScope(selector);
          if (!scoped) {
            classesIn(selector).forEach((name) => modifiers.add(name));
            continue;
          }
          for (const name of classesIn(scoped.rest)) {
            if (!scopes.has(name)) scopes.set(name, new Set());
            scopes.get(name)!.add(scoped.scope);
          }
        }
      });
    }
    return { scopes, modifiers };
  }

  /**
   * Classes that are unstyled for a reason this test is not about. PanelField
   * composes `shadow-kwf-sm`, a shadow token no theme defines (a known design
   * gap, not a packaging one).
   */
  const KNOWN_UNDEFINED = new Set(['shadow-kwf-sm']);

  /**
   * Utility classes on screen that no shipped rule styles where they are.
   * `kwf-*` classes are the components' own and may be bare hooks.
   */
  function unstyled(root: ParentNode, index: ReturnType<typeof indexStylesheets>) {
    // Whether an element sits inside a scope, asked of its ancestors: collecting
    // every descendant of every scope on each pass took most of this test's
    // time, which ran out under load.
    const missing = new Set<string>();
    for (const element of root.querySelectorAll('[class]')) {
      const parent = element.parentElement;
      for (const name of (element.getAttribute('class') ?? '').split(/\s+/)) {
        if (!name || /^kwfb?-/.test(name) || index.modifiers.has(name) || KNOWN_UNDEFINED.has(name)) continue;
        const reached = [...(index.scopes.get(name) ?? [])].some((scope) => parent?.closest(scope));
        if (!reached) missing.add(name);
      }
    }
    return missing;
  }

  const fieldFor = (type: string, index: number): FieldDefinition => {
    const descriptor = builtInDescriptors.find((d) => d.type === type);
    return {
      id: `${type}-${index}`,
      name: type,
      type,
      props: { ...descriptor?.defaultProps, ...descriptor?.a11yFixture, label: `${type} field` },
    };
  };

  const schemaOf = (fields: FieldDefinition[]) => ({ id: 'test', version: '1.0.0', settings: {}, fields });

  beforeEach(() => {
    useBuilderStore.setState({ schema: schemaOf([]), selectedFieldId: null, showPreviewPanel: false });
  });

  afterEach(cleanup);

  it('styles every utility on every surface: panels, inspector, code and preview', async () => {
    const index = indexStylesheets();
    const missing = new Set<string>();
    const collect = (root: ParentNode = document.body) => unstyled(root, index).forEach((name) => missing.add(name));

    render(<FormBuilder store={useBuilderStore} />);
    collect();

    // Each type on the canvas, selected, so the inspector draws its editors.
    // Only those two change from one type to the next, so only they are read
    // again: the whole designer, 64 times over, was most of this test's work.
    const changing = () => document.querySelectorAll('.kwf-builder-canvas, .kwf-builder-properties');
    builtInDescriptors.forEach((descriptor, i) => {
      const field = fieldFor(descriptor.type, i);
      act(() => useBuilderStore.setState({ schema: schemaOf([field]), selectedFieldId: field.id }));
      changing().forEach((region) => collect(region));
    });

    // The theme editor, the templates and the Code panel load when opened.
    const loaded: Record<string, string> = { Settings: '.kwf-builder-palette', Forms: '.kwf-builder-palette' };
    for (const tab of ['Tree', 'Settings', 'Forms', 'Components']) {
      fireEvent.click(screen.getByRole('button', { name: tab }));
      if (loaded[tab]) await waitFor(() => expect(document.querySelector(loaded[tab])).not.toBeNull());
      collect();
    }

    fireEvent.click(screen.getByRole('button', { name: 'View code' }));
    expect(await screen.findByRole('dialog', { name: 'Generated code' })).toBeTruthy();
    collect();
    fireEvent.click(screen.getByRole('button', { name: 'Close code panel' }));

    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Form Preview' })).toBeTruthy();
    collect();

    expect([...missing].sort()).toEqual([]);
    // The heaviest test here: the whole designer, every field type's editors,
    // every panel and overlay, each checked against every shipped rule. Two
    // seconds alone, many more on a loaded machine.
  }, 180_000);

  it('gives every form-theme token it reads a fallback, since no theme is required', () => {
    // The documented setup imports no theme stylesheet, so `--kwf-*` may be
    // unset. The preview frame read a bare `var(--kwf-background)`: once the
    // overlay worked, the frame was transparent over its dark backdrop and the
    // form's dark labels sat on near-black.
    const bare: string[] = [];
    postcss.parse(builderCss).walkDecls((decl) => {
      for (const [ref] of decl.value.matchAll(/var\(--kwf-[\w-]+\)/g)) {
        bare.push(`${(decl.parent as Rule).selector} → ${ref}`);
      }
    });
    expect(bare).toEqual([]);
  });
});

describe('isolation from the host page', () => {
  // The same rules as the components stylesheet: the designer is embedded in
  // a customer's app, so nothing here may restyle the rest of that app.

  const rules = () => {
    const found: Rule[] = [];
    postcss.parse(builderCss).walkRules((rule) => {
      if (rule.parent?.type === 'atrule' && /keyframes$/.test((rule.parent as { name: string }).name)) return;
      found.push(rule);
    });
    return found;
  };

  /** A rule that only sets KraftWizard's own custom properties styles nothing. */
  const onlyTokens = (rule: Rule) =>
    rule.nodes.every((node) => node.type !== 'decl' || /^--kwfb?-/.test(node.prop));

  const isScoped = (selector: string) =>
    /\.kwf-[\w-]|\[data-kwf-/.test(selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, ''));

  it('scopes every selector to KraftWizard', () => {
    const leaks = rules()
      .filter((rule) => !onlyTokens(rule))
      .flatMap((rule) => rule.selectors)
      .filter((selector) => !isScoped(selector));
    expect(leaks.slice(0, 20), `${leaks.length} selectors can match the host page`).toEqual([]);
  });

  it('initialises the --tw-* variables its utilities read, inside the designer', () => {
    const defaults = new Set<string>();
    for (const rule of rules()) {
      if (rule.selectors.every((s) => /^:where\([^)]*\) (\*|::?before|::?after)$/.test(s))) {
        rule.walkDecls(/^--tw-/, (decl) => void defaults.add(decl.prop));
      }
    }

    const undeclared = new Set<string>();
    for (const rule of rules()) {
      const own = new Set<string>();
      rule.walkDecls(/^--tw-/, (decl) => void own.add(decl.prop));
      rule.walkDecls((decl) => {
        if (decl.prop.startsWith('--')) return;
        for (const [, name] of decl.value.matchAll(/var\((--tw-[\w-]+)\)/g)) {
          if (!own.has(name) && !defaults.has(name)) undeclared.add(name);
        }
      });
    }

    expect(defaults.size, 'no scoped --tw-* defaults').toBeGreaterThan(0);
    expect([...undeclared]).toEqual([]);
  });

  it('declares those defaults for exactly the roots its utilities are scoped to', () => {
    // The scope is written twice — `important` in tailwind.config.js and the
    // defaults in builder.css. A root added to one and not the other leaves
    // its transforms and rings invalid.
    const utilityScopes = new Set<string>();
    const defaultScopes = new Set<string>();
    for (const rule of rules()) {
      for (const selector of rule.selectors) {
        const scoped = splitScope(selector);
        if (!scoped) continue;
        const scope = scoped.scope.replace(/\s+/g, '');
        if (/^ (\*|::?before|::?after)$/.test(scoped.rest)) defaultScopes.add(scope);
        else utilityScopes.add(scope);
      }
    }
    expect(utilityScopes.size).toBe(1);
    expect([...defaultScopes]).toEqual([...utilityScopes]);
  });

  it('names any keyframes in its own namespace', () => {
    const names: string[] = [];
    postcss.parse(builderCss).walkAtRules(/keyframes$/, (rule) => void names.push(rule.params));
    expect(names.filter((name) => !name.startsWith('kwf'))).toEqual([]);
  });
});
