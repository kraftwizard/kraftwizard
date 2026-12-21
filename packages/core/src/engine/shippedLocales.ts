import { isDevelopment } from '../utils/env';
import { shared } from '../utils/singleton';
import { setShippedLocaleLoader } from './i18nEngine';

/** The languages core ships beside English, in `@kraftwizard/forms-core/locales`. */
const SHIPPED = new Map([
  ['es', 'Spanish'],
  ['fr', 'French'],
]);

const loading = shared('locales:loading', () => ({ started: false, warned: new Set<string>() }));

/**
 * Spanish and French, fetched the first time a form asks for one: they were a
 * tenth of the entry every page with a form loads, and most forms need only
 * English. The form shows English until they arrive, then reads them; with
 * `@kraftwizard/forms-core/locales` imported at startup they are there for
 * the first paint and on a server.
 */
function loadShippedLocales(language: string): void {
  if (!SHIPPED.has(language)) return;
  if (isDevelopment() && !loading.warned.has(language)) {
    loading.warned.add(language);
    console.warn(
      `[KraftWizard] A form asked for ${SHIPPED.get(language)} (${language}), which loads on first use, so it shows English until it arrives. ` +
        `For ${SHIPPED.get(language)} from the first paint, and in server rendering, import '@kraftwizard/forms-core/locales' once at startup.`
    );
  }
  if (loading.started) return;
  loading.started = true;
  import('@kraftwizard/forms-core/locales').then(
    (shipped) => shipped.registerShippedLocales(),
    () => {
      // Not reachable (a bundler that dropped it): stay in English, and let
      // a later form try again.
      loading.started = false;
    }
  );
}

/** Fetch Spanish and French on first use, for the main entry (src/index.ts). */
export function installShippedLocaleLoader(): void {
  setShippedLocaleLoader(loadShippedLocales);
}
