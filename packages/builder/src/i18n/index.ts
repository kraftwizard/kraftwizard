import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { en } from './messages';
import { languageOf, translateWith, type Catalogue, type Messages, type Translate } from './translate';

export { en };
export type { Catalogue, MessageKey, Messages, Translate, Vars } from './translate';
export { dirOf, languageOf, translateWith } from './translate';

/**
 * The language packs, by language, loaded the first time a designer runs in
 * one: English loads with the designer, every other language apart from it.
 * A host that would rather not wait for one imports it from
 * `@kraftwizard/forms-builder/locales/<code>` and passes it as `messages`.
 */
const PACKS: Record<string, () => Promise<{ default: Messages }>> = {
  es: () => import('../locales/es'),
};

const loaded = new Map<string, Catalogue>();
const loading = new Map<string, Promise<Catalogue>>();

/** The pack for a locale's language, if it has loaded; `null` for English or a language with none. */
export function loadedPack(locale: string): Catalogue | null {
  return loaded.get(languageOf(locale)) ?? null;
}

/**
 * Load the pack for a locale's language. Resolves to `null` for English or a
 * language with no pack; a failed load is tried once more, then left for the
 * next designer to try again.
 */
export function loadPack(locale: string): Promise<Catalogue | null> {
  const language = languageOf(locale);
  const load = PACKS[language];
  if (!load || language === 'en') return Promise.resolve(null);
  const done = loaded.get(language);
  if (done) return Promise.resolve(done);
  let p = loading.get(language);
  if (!p) {
    p = load()
      .catch(load)
      .then(
        (module) => {
          const pack = module.default as Catalogue;
          loaded.set(language, pack);
          return pack;
        },
        (error) => {
          loading.delete(language);
          throw error;
        }
      );
    loading.set(language, p);
  }
  return p;
}

/** The pack for `locale`, once it has loaded; English until then. */
export function useLanguagePack(locale: string): Catalogue | null {
  const [state, setState] = useState(() => ({ locale, pack: loadedPack(locale) }));
  useEffect(() => {
    let live = true;
    const ready = loadedPack(locale);
    if (ready || !PACKS[languageOf(locale)]) {
      setState((s) => (s.locale === locale && s.pack === ready ? s : { locale, pack: ready }));
      return;
    }
    loadPack(locale).then(
      (pack) => live && setState({ locale, pack }),
      // English stays: a designer in the wrong language beats no designer.
      () => undefined
    );
    return () => {
      live = false;
    };
  }, [locale]);
  return state.locale === locale ? state.pack : loadedPack(locale);
}

/**
 * The translate function for a language and a host's strings: the
 * language's pack once it has loaded, the host's `messages` over it.
 * Compared by content, so inline `messages` cost nothing.
 */
export function useTranslate(locale = 'en', messages?: Messages): Translate {
  const pack = useLanguagePack(locale);
  const messagesKey = messages ? JSON.stringify(messages) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => translateWith(en, locale, pack, messages), [locale, pack, messagesKey]);
}

/** The designer's strings in English, for panels used outside a `<FormBuilder>`. */
const english = translateWith(en);

const I18nContext = createContext<Translate>(english);

/** Gives the designer parts inside it their strings. `<FormBuilder>` provides its own. */
export const I18nProvider = I18nContext.Provider;

/** The translate function of the designer this component is part of. */
export function useT(): Translate {
  return useContext(I18nContext);
}
