// Types only: the keys of the English catalogue, none of its strings.
import type { EnglishKey } from './messages';
import type { WorksheetKey } from './worksheet';

/**
 * A key of the designer's strings: one the designer ships, a plural form of
 * one, or a field type's own text, which comes from its descriptor in
 * English unless `messages` gives it — `type.<type>` for a type's name,
 * `category.<category>` for a palette group, `prop.<key>` (or
 * `prop.<type>.<key>`) for a setting's label and `hint.<key>` for its hint.
 */
export type MessageKey =
  | EnglishKey
  | WorksheetKey
  | Plural<EnglishKey>
  | `type.${string}`
  | `category.${string}`
  | `prop.${string}`
  | `hint.${string}`;

/** A plural string's other forms, for languages with more than one and other. */
type Plural<K> = K extends `${infer B}.other` ? `${B}.${'zero' | 'two' | 'few' | 'many'}` : never;

/** The designer's strings by key. Pass some as `messages` to replace them; a key that isn't one is a type error. */
export type Messages = { [K in MessageKey]?: string };

/** Strings by any key, as the designer holds them. */
export type Catalogue = Record<string, string>;

/** Values put into a string's `{placeholders}`. */
export type Vars = Record<string, string | number>;

/** A translate function: `t(key, vars?)`, plus `t.n` for counted strings. */
export interface Translate {
  (key: MessageKey, vars?: Vars | null, fallback?: string): string;
  /** `key.one` or `key.other` (or the language's own plural form), with `{n}` set to `count`. */
  n(key: string, count: number, vars?: Vars): string;
  /** The designer's language, as given. */
  locale: string;
  /** Which way the designer's own interface reads. */
  dir: 'ltr' | 'rtl';
}

/** Languages written right to left. */
const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'yi', 'dv', 'ckb', 'sd', 'ug']);

/** A tag's language: `es` of `es-MX`. */
export const languageOf = (locale: string): string => locale.replace(/_/g, '-').split('-')[0].toLowerCase();

/** Which way a language reads. */
export const dirOf = (locale: string): 'ltr' | 'rtl' => (RTL_LANGUAGES.has(languageOf(locale)) ? 'rtl' : 'ltr');

const rules = new Map<string, Intl.PluralRules>();
function pluralOf(locale: string, count: number): string {
  let r = rules.get(locale);
  if (!r) {
    try {
      r = new Intl.PluralRules(locale);
    } catch {
      r = new Intl.PluralRules('en');
    }
    rules.set(locale, r);
  }
  return r.select(count);
}

/**
 * A {@link Translate} over these strings. A key the host's `messages` lack
 * falls back to the language pack, then to English, then to the call's
 * fallback or the key itself.
 */
export function translateWith(en: Catalogue, locale = 'en', pack?: Catalogue | null, overrides?: Messages | Catalogue | null): Translate {
  const own = overrides as Catalogue | null | undefined;
  const raw = (key: string): string | undefined => own?.[key] ?? pack?.[key] ?? en[key];
  const t = ((key: string, vars?: Vars | null, fallback?: string) => {
    const s = raw(key) ?? fallback ?? key;
    return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m)) : s;
  }) as Translate;
  t.n = (key, count, vars = {}) => {
    const form = pluralOf(locale, count);
    const k = form !== 'other' && raw(`${key}.${form}`) !== undefined ? `${key}.${form}` : count === 1 && raw(`${key}.one`) !== undefined ? `${key}.one` : `${key}.other`;
    return t(k as MessageKey, { n: count, ...vars });
  };
  t.locale = locale;
  t.dir = dirOf(locale);
  return t;
}
