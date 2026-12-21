import type { LocaleConfig } from './i18nEngine';
import { shared } from '../utils/singleton';

/**
 * The registered locales, by tag and by bare language, shared by every copy
 * of core on the page. Apart from the engine so `../locales` can register
 * Spanish and French without bringing a second engine with it.
 */
export const locales = shared('locales', () => new Map<string, LocaleConfig>());

/**
 * Bumped whenever a locale is registered, so a form already on screen reads
 * one that arrives after it: Spanish loaded on first use, a host's own.
 */
const changes = shared('locales:changes', () => ({ version: 0, listeners: new Set<() => void>() }));

export const localesVersion = () => changes.version;

export function subscribeToLocales(listener: () => void): () => void {
  changes.listeners.add(listener);
  return () => changes.listeners.delete(listener);
}

/** `locale` under `keys`, and the forms on screen told. */
export function setLocales(keys: string[], locale: LocaleConfig): void {
  for (const key of keys) locales.set(key, locale);
  changes.version += 1;
  for (const listener of changes.listeners) listener();
}

/** `es_ES` written as the `es-ES` a BCP 47 tag is. */
export const normaliseCode = (code: string) => code.replace(/_/g, '-');

/** A tag's language: `de` of `de-AT`. */
export const languageOf = (code: string) => normaliseCode(code).split('-')[0].toLowerCase();

/**
 * A locale core ships (`../locales`), under its tag and its bare language as
 * the built-in ones always were, unless one is registered there already: a
 * host's own Spanish, registered first, is kept.
 */
export function registerShippedLocale(locale: LocaleConfig): void {
  const free = [locale.code, languageOf(locale.code)].filter((key) => !locales.has(key));
  if (free.length) setLocales(free, locale);
}
