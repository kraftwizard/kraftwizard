import { describe, it, expect, vi, afterEach } from 'vitest';
import { resolveLocale } from '../engine/i18nEngine';
import { installShippedLocaleLoader } from '../engine/shippedLocales';

/**
 * A form asking for Spanish without the locales imported shows English at
 * first: in a development build that is said once, with the import to add,
 * so it reads as a setting to fix rather than a quiet default.
 */

vi.mock('@kraftwizard/forms-core/locales', () => new Promise(() => undefined));
// As the main entry does.
installShippedLocaleLoader();
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the development warning', () => {
  it('names the import to add, once per language, in development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    resolveLocale('es');
    resolveLocale('es-ES');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toMatch(/Spanish \(es\).*import '@kraftwizard\/forms-core\/locales'/s);
  });

  it('stays silent in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    resolveLocale('fr');
    expect(warn).not.toHaveBeenCalled();
  });
});
