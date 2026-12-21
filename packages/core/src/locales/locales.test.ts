import { describe, it, expect } from 'vitest';
import { getAvailableLocales, registerLocale, resolveLocale } from '../engine/i18nEngine';
import { spanishLocale as spanish } from './es';
import { frenchLocale as french } from './fr';

/**
 * Core's Spanish and French live in `@kraftwizard/forms-core/locales`, out of
 * the main entry every page with a form loads (a tenth of it). Imported,
 * they answer as the built-in ones always did; a host's own come first.
 */

describe('the shipped locales', () => {
  it('are registered by importing their entry, and answer as before', async () => {
    expect(getAvailableLocales().map((l) => l.code)).toEqual(['en-US']);

    // A host's own regional Spanish, registered first.
    const mexican = { ...spanish, code: 'es-MX', name: 'Español (México)' };
    registerLocale(mexican);
    const shipped = await import('./index');
    shipped.registerShippedLocales();

    expect(getAvailableLocales().map((l) => l.code)).toEqual(['en-US', 'es-MX', 'es-ES', 'fr-FR']);
    // `es` is the shipped Spanish, under its bare language as it always was.
    expect(resolveLocale('es')).toBe(spanish);
    expect(resolveLocale('es-MX')).toBe(mexican);
    expect(resolveLocale('fr_FR')).toBe(french);
    expect(resolveLocale('fr-CA')).toBe(french);
  });

  it('keep a host’s own locale registered under the same code', async () => {
    const custom = { ...french, name: 'Français (maison)' };
    registerLocale(custom);
    (await import('./index')).registerShippedLocales();
    expect(resolveLocale('fr-FR')).toBe(custom);
  });
});

describe('a server’s check', () => {
  it('reads Spanish, fetched for the first check that asks for it', async () => {
    const { validateValues } = await import('../store/validateValues');
    const { FieldTypeRegistry } = await import('../registry/descriptor');
    const registry = new FieldTypeRegistry();
    registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });
    const schema = { id: 's', version: '1', fields: [{ id: 'a', name: 'a', type: 'text', props: { required: true } }] };
    const result = await validateValues(schema, {}, { registry, locale: 'es-ES' });
    expect(result.errors.a).toBe('Este campo es obligatorio');
  });
});
