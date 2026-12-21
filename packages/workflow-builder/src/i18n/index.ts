import { en, es } from './messages';
import { translateWith, type Catalogue, type Locale, type LocaleTable, type MessageKey, type Messages, type Translate } from './translate';
import { setErrorDetails, type ErrorDetails } from './errorText';

export { en, es };

export type { Catalogue, Locale, MessageKey, Messages, Translate };
export { dirOf, intlLocale, RTL_LOCALES } from './translate';
export { errorText } from './errorText';

/** The UI strings that load with the editor: English and Spanish. Other languages come as packs a host passes in `messages`. */
export const LOCALES: { en: Catalogue; es: Catalogue } & Partial<Record<Locale, Catalogue>> = { en, es };

/**
 * Adds strings that arrive with code loaded later — a panel or dialog opened
 * for the first time — so the strings don't load up front either. A host's
 * overrides still win.
 */
export function addMessages(pack: Partial<Record<Locale, Catalogue>>): void {
  for (const locale of Object.keys(pack) as Locale[]) LOCALES[locale] = Object.assign(LOCALES[locale] ?? {}, pack[locale]);
}

/**
 * A {@link Translate} function for a locale. A key missing from the overrides
 * falls back to the locale's strings, then English, then the call's fallback
 * or the key itself.
 */
export function makeTranslate(locale: Locale = 'en', overrides?: Messages | Record<string, string> | null): Translate {
  return translateWith(LOCALES as LocaleTable, locale, overrides);
}

/**
 * A step setting's label: `field.<type>.<name>` or `field.<name>` from the
 * host, a pack or the Spanish extras, then the step's own (English) label.
 */
export function fieldLabel(t: Translate, type: string, name: string, label: string): string {
  return t(`field.${type}.${name}`, null, '') || t(`field.${name}`, null, '') || label;
}

/**
 * A problem's message in the editor's language, by its code, with the
 * function or pipe it names; the message as written when there's no string.
 */
export function issueText(t: Translate, i: { code: string; message: string }): string {
  return t(`issue.${i.code}`, { name: /^\|?\s*([\w$.]+)/.exec(i.message)?.[1] ?? '', detail: i.message }, i.message);
}

type Pack = Promise<{ help: Catalogue }>;
/** Help for the built-in steps' settings, by locale: only the settings form shows it, so it loads apart from the editor and the packs. */
const HELP: Record<Locale, () => Pack> = {
  en: () => import('./help/en'),
  es: () => import('./help/es'),
  fr: () => import('./help/fr'),
  de: () => import('./help/de'),
  'pt-BR': () => import('./help/pt-BR'),
  ar: () => import('./help/ar'),
  he: () => import('./help/he'),
};
const extras = new Map<Locale, Promise<void>>();
const extrasLoaded = new Set<Locale>();

/**
 * Loads strings a locale needs only in the settings form — help for the
 * built-in steps' settings in English and in the locale, the Spanish step
 * names, labels and option labels, and the forms renderer's own Spanish or
 * French (its validation messages and the components' labels, which the
 * Spanish and French help packs import), which it otherwise fetches only when
 * a form first draws — the first time an editor runs in that locale. The
 * editor starts it on mount, so it has normally arrived before a step is
 * opened. Resolves once they're registered; null when there is nothing (more)
 * to load.
 */
export function loadLocaleExtras(locale: Locale): Promise<void> | null {
  if (extrasLoaded.has(locale) || !HELP[locale]) return null;
  const load = () => Promise.all([HELP.en(), locale === 'en' ? null : HELP[locale](), locale === 'es' ? import('./es-steps') : null]);
  // Tried once more, then left for the next editor to try again (G-07).
  let p = extras.get(locale);
  if (!p) {
    p = load()
      .catch(load)
      .then(
        ([en, own, steps]) => {
          addMessages({ en: en.help, ...(own ? { [locale]: { ...steps?.esSteps, ...own.help } } : {}) });
          extrasLoaded.add(locale);
        },
        (e) => {
          extras.delete(locale);
          throw e;
        }
      );
    extras.set(locale, p);
  }
  return p;
}

type StringPack = { strings: Catalogue; details?: ErrorDetails };

/**
 * Strings only one screen shows, by locale, loaded apart from the editor and
 * the packs the first time that screen shows in a locale, with the English
 * ones. The loader resolves once they're registered; null when they already are.
 */
function lazyStrings(table: Record<Locale, () => Promise<StringPack>>, english?: (pack: StringPack) => void): (locale: Locale) => Promise<void> | null {
  const loads = new Map<Locale, Promise<void> | true>();
  return (locale) => {
    const had = loads.get(locale);
    if (had === true || !table[locale]) return null;
    if (had) return had;
    const load = () => Promise.all([table.en(), locale === 'en' ? null : table[locale]()]);
    // Tried once more, then left for the next screen to try again (G-07).
    const p = load()
      .catch(load)
      .then(
        ([en, own]) => {
          english?.(en);
          addMessages({ en: en.strings, ...(own ? { [locale]: own.strings } : {}) });
          loads.set(locale, true);
        },
        (e) => {
          loads.delete(locale);
          throw e;
        }
      );
    loads.set(locale, p);
    return p;
  };
}

/** Run and step error strings by code, for the run screens and the test run log. */
export const loadErrorStrings = lazyStrings(
  {
    en: () => import('./errors/en'),
    es: () => import('./errors/es'),
    fr: () => import('./errors/fr'),
    de: () => import('./errors/de'),
    'pt-BR': () => import('./errors/pt-BR'),
    ar: () => import('./errors/ar'),
    he: () => import('./errors/he'),
  },
  (en) => en.details && setErrorDetails(en.details)
);

/** The New connection dialog's strings and its auth schemes' field labels. */
export const loadConnectionStrings = lazyStrings({
  en: () => import('./connections/en'),
  es: () => import('./connections/es'),
  fr: () => import('./connections/fr'),
  de: () => import('./connections/de'),
  'pt-BR': () => import('./connections/pt-BR'),
  ar: () => import('./connections/ar'),
  he: () => import('./connections/he'),
});
