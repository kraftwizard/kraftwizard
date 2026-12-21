/**
 * @kraftwizard/forms-core/locales — core's Spanish and French strings.
 *
 * Kept out of the main entry, which every page with a form loads: a form
 * needs one language, and the two dictionaries were a tenth of that entry.
 * The main entry fetches this one the first time a form asks for Spanish or
 * French, and shows English until it arrives. Importing it registers both,
 * for the first paint and for server rendering:
 *
 * ```ts
 * import '@kraftwizard/forms-core/locales';
 * ```
 *
 * `@kraftwizard/forms-core/server/validate` fetches them when a check asks for one.
 */
import { registerShippedLocale } from '../engine/localeRegistry';
import { spanishLocale } from './es';
import { frenchLocale } from './fr';

export { spanishLocale, frenchLocale };

/**
 * Register Spanish (`es`, `es-ES`) and French (`fr`, `fr-FR`), each unless
 * a locale is registered under that code already. Safe to call more than
 * once.
 */
export function registerShippedLocales(): void {
  registerShippedLocale(spanishLocale);
  registerShippedLocale(frenchLocale);
}

registerShippedLocales();
