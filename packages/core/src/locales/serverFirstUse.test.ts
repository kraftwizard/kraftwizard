import { describe, it, expect, vi } from 'vitest';
import { validateValues } from '../store/validateValues';
import { FieldTypeRegistry } from '../registry/descriptor';

/**
 * `validateValues` fetches Spanish and French for the first check that asks,
 * out of `./server/validate`. The first check must say what every later one
 * does, however many start at once, and with no file to load it answers in
 * English: never a failed submission.
 */

const fetches = vi.hoisted(() => ({ count: 0 }));
vi.mock('@kraftwizard/forms-core/locales', async (importOriginal) => {
  fetches.count += 1;
  return importOriginal();
});

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });
const schema = { id: 's', version: '1', fields: [{ id: 'a', name: 'a', type: 'text', props: { required: true } }] };
const check = (locale?: string) => validateValues(schema, {}, { registry, locale });

describe('the first check in a language', () => {
  it('reads what every later check does, in English without fetching anything', async () => {
    expect((await check('en')).errors.a).toBe('This field is required');
    expect((await check()).errors.a).toBe('This field is required');
    expect(fetches.count).toBe(0);
  });

  it('gives the same messages to concurrent first checks, in each language', async () => {
    const results = await Promise.all([check('es'), check('fr'), check('es-ES'), check('fr-FR'), check('es'), check('fr')]);
    expect(results.map((r) => r.errors.a)).toEqual([
      'Este campo es obligatorio',
      'Ce champ est obligatoire',
      'Este campo es obligatorio',
      'Ce champ est obligatoire',
      'Este campo es obligatorio',
      'Ce champ est obligatoire',
    ]);
    expect((await check('es')).errors.a).toBe('Este campo es obligatorio');
    expect(fetches.count).toBe(1);
  });
});
