import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILT_IN_STEPS } from '@kraftwizard/workflow-core';
// The kit's own link builders, from source: the test runs in Node, without the kit's components.
import { ACCOUNT_ORIGIN, contactUrl } from '../../site-kit/src/products';

/**
 * Keeps the site's words tied to what exists. The prototype said 28
 * built-in steps while the registry held 31, the kind of number that is
 * right when written and wrong a commit later. It also had buttons for things
 * that aren't real yet — a GitHub link to a private repository, StackBlitz
 * projects, an RSS feed, a licence switch with no key behind it — which the
 * site leaves out until they are.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, '../src');
/** The chrome both sites share — nav, footer, Products menu — is the site kit's. */
const KIT = join(HERE, '../../site-kit/src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** The site's own source and the kit's, without the generated icon sprite. */
const SOURCES = [...files(SRC), ...files(KIT)].filter((f) => !f.endsWith('iconSprite.ts'));
const read = (f: string) => readFileSync(f, 'utf8');
const label = (f: string) => relative(join(HERE, '../..'), f);

describe('the site quotes the real step count', () => {
  it.each(SOURCES.map((f) => [label(f), f] as const))('%s', (_, file) => {
    const claims = [...read(file).matchAll(/(?<![\w-])(\d+)\s+(?:built-in\s+)?steps?\b(?!\s+(?:of|up|back|ahead|later))/gi)]
      .filter((m) => /built-in/i.test(m[0]) || /\bsteps\b/i.test(m[0]))
      .map((m) => Number(m[1]))
      // Small counts are about something else: "3 steps", "two steps", a run's steps.
      .filter((n) => n >= 20);
    for (const n of claims) expect(n, `${label(file)} says ${n} steps; the registry has ${BUILT_IN_STEPS.length}`).toBe(BUILT_IN_STEPS.length);
  });
});

describe('what isn’t real yet stays off the site', () => {
  const all = SOURCES.map((f) => [label(f), read(f)] as const);

  it('links nowhere on GitHub: the repository is private', () => {
    for (const [name, text] of all) expect(text, name).not.toMatch(/github\.com|aria-label="GitHub|>GitHub</i);
  });

  it('offers no StackBlitz projects and no RSS feed', () => {
    for (const [name, text] of all) {
      expect(text, name).not.toMatch(/stackblitz/i);
      expect(text, name).not.toMatch(/\bRSS\b|\/feed\.xml|application\/rss/);
    }
  });

  it('has no licence switch: there is no key to switch to', () => {
    for (const [name, text] of all) expect(text, name).not.toMatch(/licSwitch|White-label<\/span>|setLicensed|licensed:\s*(true|false)/);
  });

  it('sells every tier through Contact sales on the account site: no price, no mailto Buy button', () => {
    const pricing = read(join(SRC, 'app/pricing/page.tsx'));
    for (const tier of ['internal', 'saas', 'oem']) expect(pricing, tier).toContain(`contact('${tier}')}>Contact sales<`);
    expect(pricing).toContain("const contact = (tier: 'internal' | 'saas' | 'oem') => contactUrl('workflow', tier);");
    expect(pricing).toContain("href={contactUrl('suite')}>Contact sales<");
    expect(pricing.match(/>Contact sales</g)).toHaveLength(4);
    expect(pricing).not.toMatch(/mailto:|SALES_EMAIL|>Buy\b|checkout\(/);
  });

  it('links Contact sales to the account site, with the product and tier', () => {
    expect(contactUrl('workflow', 'saas')).toBe(`${ACCOUNT_ORIGIN}/contact?product=workflow&tier=saas`);
    expect(contactUrl('suite')).toBe(`${ACCOUNT_ORIGIN}/contact?product=suite`);
  });

  it('sends early access to Contact sales on the account site, not to a mail app', () => {
    const early = read(join(SRC, 'components/workflow/EarlyAccess.tsx'));
    expect(early).toContain("href={contactUrl('workflow')}>");
    expect(contactUrl('workflow')).toBe(`${ACCOUNT_ORIGIN}/contact?product=workflow`);
  });

  it('leaves no mailto: on the site but the footer’s general Contact', () => {
    const mailtos = SOURCES.flatMap((f) => [...read(f).matchAll(/mailto:/g)].map(() => label(f)));
    expect(mailtos).toEqual(['site-kit/src/SiteFooter.tsx']);
  });

  it('answers the refund question: none, since the free version only adds a badge', () => {
    const pricing = read(join(SRC, 'app/pricing/page.tsx'));
    expect(pricing).toContain('<h3>Can we get a refund?</h3><p>No. The builder is fully usable without a key');
  });
});

describe('links between pages land somewhere', () => {
  const docs = read(join(SRC, 'app/docs/sections.tsx'));
  const sections = new Set([...docs.matchAll(/<section id="([^"]+)"/g)].map((m) => m[1]));

  it('every /docs#… link names a section of the docs', () => {
    const anchors = SOURCES.flatMap((f) => [...read(f).matchAll(/["'`]\/docs#([a-z0-9-]+)/g)].map((m) => [label(f), m[1]] as const));
    expect(anchors.length).toBeGreaterThan(3);
    for (const [name, anchor] of anchors) expect(sections.has(anchor), `${name} links to /docs#${anchor}`).toBe(true);
  });

  it('every #… link inside the docs names a section', () => {
    for (const [, anchor] of docs.matchAll(/href="#([a-z0-9-]+)"/g)) expect(sections.has(anchor), `#${anchor}`).toBe(true);
  });
});

describe('no price on any page', () => {
  it('quotes no dollar amount and no wildcard licence on pricing, the home page or its FAQ', () => {
    for (const file of ['app/pricing/page.tsx', 'app/page.tsx', 'data/home.ts']) {
      const text = read(join(SRC, file));
      expect(text, file).not.toMatch(/\$\s?\d|\d+%\s*off/i);
      expect(text, file).not.toMatch(/wildcard|\*\.[a-z]/i);
    }
  });
});
