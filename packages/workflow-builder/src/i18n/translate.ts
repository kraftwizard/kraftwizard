/** The translate function, apart from the shipped catalogue, so a screen can bring its own strings without loading the editor's. */
// Types only: the keys of the catalogue and the packs that load later, none of their strings.
import type { EnglishKey } from './messages';
import type { settingsMessages } from '../builder/panels/Settings.messages';
import type { templatesMessages } from '../builder/panels/Templates.messages';
import type { versionsMessages } from '../builder/panels/Versions.messages';
import type { testsMessages } from '../builder/panels/TestCases.messages';
import type { commentsMessages } from '../builder/panels/Comments.messages';
import type { copilotMessages } from '../builder/panels/Copilot.messages';
import type { dialogsMessages } from '../builder/overlays/HostOverlays.messages';
import type { shortcutsMessages } from '../builder/overlays/Shortcuts.messages';
import type { paletteMessages } from '../builder/overlays/Palette.messages';
import type { variablePickerMessages } from '../builder/inspector/VariablePicker.messages';
import type { casesMessages } from '../builder/inspector/CasesField.messages';
import type { saveErrorMessages } from '../builder/SaveError.messages';
import type { opsMessages } from '../ops/ops.messages';
import type { explainMessages } from '../runs/Explain.messages';

/**
 * A language the builder has UI strings for. English and Spanish load with the
 * editor and are supported; the others are draft packs, not yet reviewed by
 * native speakers, that a host imports from
 * `@kraftwizard/workflow-builder/locales/<code>` and passes as `messages`.
 */
export type Locale = 'en' | 'es' | 'fr' | 'de' | 'pt-BR' | 'ar' | 'he';
type Packs =
  | typeof settingsMessages
  | typeof templatesMessages
  | typeof versionsMessages
  | typeof testsMessages
  | typeof commentsMessages
  | typeof copilotMessages
  | typeof dialogsMessages
  | typeof shortcutsMessages
  | typeof paletteMessages
  | typeof variablePickerMessages
  | typeof casesMessages
  | typeof saveErrorMessages
  | typeof opsMessages
  | typeof explainMessages;
type Shipped = EnglishKey | (Packs extends infer P ? (P extends { en: infer E } ? keyof E : never) : never);
/** A plural string's other forms: Arabic's zero, two, few and many, and the many of French and Portuguese. */
type Forms<K> = K extends `${infer B}.other` ? `${B}.${'zero' | 'two' | 'few' | 'many'}` : never;
/**
 * A UI string's key: one the editor ships, a plural form of one, a
 * step's (`step.<type>`), its group's, port's or settings field's (`field.<type>.<name>`), the host's own steps' included,
 * or a run error's by its code (`err.<code>`).
 */
export type MessageKey = Shipped | Forms<Shipped> | `step.${string}` | `group.${string}` | `port.${string}` | `field.${string}` | `err.${string}`;
/** UI strings by key, such as `term.workflow`. A host passes some to override the shipped ones; a key that isn't one is a type error. */
export type Messages = { [K in MessageKey]?: string };
/** Strings by any key, as the editor stores them. */
export type Catalogue = Record<string, string>;

/** A translate function: `t(key, vars?, fallback?)`, plus `t.n` for plurals. */
export interface Translate {
  (key: string, vars?: Record<string, string | number> | null, fallback?: string): string;
  n(key: string, count: number, vars?: Record<string, string | number>): string;
  locale: Locale;
}

/** Shipped strings by locale. English is always there; it is what every other locale falls back to. */
export type LocaleTable = { en: Catalogue } & Partial<Record<Locale, Catalogue>>;

/** Locales written right to left. */
export const RTL_LOCALES: readonly Locale[] = ['ar', 'he'];

/** The text direction of a locale. */
export const dirOf = (locale: string): 'ltr' | 'rtl' => (RTL_LOCALES.includes(locale as Locale) ? 'rtl' : 'ltr');

/** The locale passed to `Intl` for dates and numbers: English and Spanish keep the regional forms they always had. */
export const intlLocale = (locale: string): string => (locale === 'en' ? 'en-GB' : locale === 'es' ? 'es-ES' : locale);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const rules = new Map<string, Intl.PluralRules>();
const pluralOf = (locale: string, count: number) => {
  let r = rules.get(locale);
  if (!r) rules.set(locale, (r = new Intl.PluralRules(locale)));
  return r.select(count);
};

/**
 * A {@link Translate} over these strings. A key missing from the overrides
 * falls back to the locale's strings, then English, then the call's fallback
 * or the key itself.
 */
export function translateWith(locales: LocaleTable, locale: Locale = 'en', overrides?: Messages | Catalogue | null): Translate {
  const en = locales.en;
  const base = locales[locale] ?? en;
  const own = overrides as Catalogue | null | undefined;
  const raw = (key: string): string | undefined => own?.[key] ?? base[key] ?? en[key];
  const term = (plural: boolean) => raw(plural ? 'term.workflows' : 'term.workflow') ?? (plural ? 'workflows' : 'workflow');
  const t = ((key: string, vars?: Record<string, string | number> | null, fallback?: string) => {
    let s = raw(key) ?? fallback ?? key;
    s = s.replace(/\{(workflow|Workflow|workflows|Workflows)\}/g, (_m, w: string) => {
      const v = term(w.toLowerCase() === 'workflows');
      return w[0] === 'W' ? cap(v) : v;
    });
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m));
    return s;
  }) as Translate;
  // The language's plural form (Arabic has six), or `other` where a pack has no string for it. English and Spanish keep one/other.
  t.n = (key, count, vars = {}) => {
    const form = locale === 'en' || locale === 'es' ? (count === 1 ? 'one' : 'other') : pluralOf(locale, count);
    const k = form !== 'other' && raw(`${key}.${form}`) === undefined ? `${key}.other` : `${key}.${form}`;
    return t(k, { n: count, ...vars });
  };
  t.locale = locale;
  return t;
}
