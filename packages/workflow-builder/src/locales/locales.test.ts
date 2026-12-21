import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { es, loadLocaleExtras, makeTranslate, type Catalogue as Messages, type Locale } from '../i18n';
import { englishCatalogue, isHelp, PACKS } from '../test/catalogue';
import { esSteps } from '../i18n/es-steps';
import { help as esHelp } from '../i18n/help/es';
import { BUILT_IN_STEPS } from '@kraftwizard/workflow-core';

/** The language packs under `./locales/<code>` (EMB-23). */
const CODES = ['fr', 'de', 'pt-BR', 'ar', 'he'] as const;
/** Plural forms a pack may leave to `other`: French and Portuguese `many` is only for exact millions. */
const OPTIONAL_FORMS: Partial<Record<string, string[]>> = { fr: ['many'], 'pt-BR': ['many'], es: ['many'] };

const english = englishCatalogue();
const VARS = /\{(\w+)\}/g;
const TERMS = /^(workflow|Workflow|workflows|Workflows)$/;
const varsOf = (s: string) => new Set([...s.replace(/\{\{[^}]*\}\}/g, '').matchAll(VARS)].map((m) => m[1]).filter((v) => !TERMS.test(v)));
// `{{<step>.values.<name>}}`: the words in angle brackets are for the reader and are translated.
const templatesOf = (s: string) => [...s.matchAll(/\{\{[^}]*\}\}/g)].map((m) => m[0].replace(/<[^>]*>/g, '<>')).sort();

/** The keys a pack for this language must have: plural strings in each of its forms, everything else as in English. */
function expectedKeys(locale: string): { required: Set<string>; allowed: Set<string> } {
  const forms = new Intl.PluralRules(locale).resolvedOptions().pluralCategories as string[];
  const required = new Set<string>();
  const allowed = new Set<string>();
  for (const key of Object.keys(english)) {
    const m = /^(.*)\.(one|other)$/.exec(key);
    if (m && english[`${m[1]}.one`] !== undefined && english[`${m[1]}.other`] !== undefined) {
      for (const f of forms) {
        allowed.add(`${m[1]}.${f}`);
        if (!OPTIONAL_FORMS[locale]?.includes(f)) required.add(`${m[1]}.${f}`);
      }
    } else {
      required.add(key);
      allowed.add(key);
    }
  }
  return { required, allowed };
}

/** Words the runtime reads literally, so a translation keeps them as they are. */
const LITERAL: Record<string, string[]> = { 'field.ai.extract.fields.help': ['text', 'number', 'yes/no', 'date', 'list'] };

/**
 * Problems with one pack: missing or unknown keys, lost or invented
 * placeholders, and `{{ }}` changed. The `{workflow}` term may be left out
 * where the sentence reads better without it.
 */
function problems(locale: string, pack: Messages): string[] {
  const out: string[] = [];
  const { required, allowed } = expectedKeys(locale);
  for (const k of required) if (!pack[k]?.trim()) out.push(`missing ${k}`);
  for (const k of Object.keys(pack)) if (!allowed.has(k)) out.push(`unknown ${k}`);
  for (const [k, s] of Object.entries(pack)) {
    const plural = /^(.*)\.(zero|one|two|few|many|other)$/.exec(k);
    const source = plural && english[`${plural[1]}.other`] !== undefined ? english[`${plural[1]}.other`] : english[k];
    if (source === undefined) continue;
    const want = varsOf(source);
    const got = varsOf(s);
    for (const v of got) if (!want.has(v)) out.push(`${k}: unknown placeholder {${v}}`);
    // A plural form for a single number (one, two) may say it in words instead of {n}.
    for (const v of want) if (!got.has(v) && !(plural && plural[2] !== 'other' && v === 'n')) out.push(`${k}: lost placeholder {${v}}`);
    if (templatesOf(source).join() !== templatesOf(s).join()) out.push(`${k}: changed a {{ }} reference`);
    for (const w of LITERAL[k] ?? []) if (!s.includes(w)) out.push(`${k}: translated the keyword “${w}”, which the runtime reads as it is`);
  }
  return out;
}

describe('language packs (EMB-23)', () => {
  for (const code of CODES) {
    it(`${code} has every string, with its placeholders`, async () => {
      expect(existsSync(join(import.meta.dirname, `${code}.ts`)), `src/locales/${code}.ts`).toBe(true);
      // Settings help loads apart from the pack (LIB-09); together they must have every string.
      const pack = { ...((await import(`./${code}.ts`)) as Record<string, Messages>).default, ...((await import(`../i18n/help/${code}.ts`)) as { help: Messages }).help };
      expect(problems(code, pack)).toEqual([]);
      // Translated, not copied: a few words (Zoom, JSON, OK) read the same in every language.
      const same = Object.keys(pack).filter((k) => pack[k] === english[k] && /[a-z]{4}/.test(pack[k]));
      expect(same.length / Object.keys(pack).length, same.slice(0, 20).join(', ')).toBeLessThan(0.08);
    });
  }

  it('Spanish, which loads with the editor, has every string too', () => {
    const all: Messages = { ...es };
    for (const p of PACKS) Object.assign(all, p.es);
    Object.assign(all, esSteps, esHelp);
    expect(problems('es', all)).toEqual([]);
  });

  it('keeps settings help out of the packs, which a host loads up front, and in the help files the settings form loads (LIB-09)', async () => {
    const help = Object.keys(english).filter(isHelp);
    expect(help.length).toBeGreaterThan(100);
    for (const code of CODES) {
      const pack = ((await import(`./${code}.ts`)) as Record<string, Messages>).default;
      expect(Object.keys(pack).filter(isHelp), code).toEqual([]);
    }
    expect(Object.keys(esSteps).filter(isHelp)).toEqual([]);
  });

  it('gives every setting of every built-in step its help, in English and once loaded in each language (LIB-09)', async () => {
    const fields = BUILT_IN_STEPS.flatMap((m) => m.settings.map((f) => `field.${m.type}.${f.name}.help`));
    expect(fields.filter((k) => !english[k])).toEqual([]);
    for (const code of ['es', ...CODES] as Locale[]) {
      await loadLocaleExtras(code);
      const t = makeTranslate(code);
      expect(fields.filter((k) => !t(k, null, '') || t(k, null, '') === english[k]), code).toEqual([]);
    }
  });

  it('uses each language’s plural forms, and `other` where a pack has none', () => {
    const ar = makeTranslate('ar', { 'x.zero': 'zero', 'x.one': 'one', 'x.two': 'two', 'x.few': '{n} few', 'x.many': '{n} many', 'x.other': '{n} other' });
    expect([0, 1, 2, 3, 11, 100].map((n) => ar.n('x', n))).toEqual(['zero', 'one', 'two', '3 few', '11 many', '100 other']);
    const fr = makeTranslate('fr', { 'x.one': '{n} un', 'x.other': '{n} autres' });
    expect([0, 1, 2, 1_000_000].map((n) => fr.n('x', n))).toEqual(['0 un', '1 un', '2 autres', '1000000 autres']);
    // English and Spanish keep exactly what they did: 0 is plural.
    expect(makeTranslate('en').n('lib.hidden', 0)).toBe('0 steps aren’t available in this workspace.');
    expect(makeTranslate('es' as Locale).n('lib.hidden', 1_000_000)).toContain('1000000');
  });
});
