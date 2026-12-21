import { describe, it, expect, vi } from 'vitest';
import { validateValues } from '../store/validateValues';
import { FieldTypeRegistry } from '../registry/descriptor';

/** With the languages out of reach, a server checks in English: the submission still goes through. */

vi.mock('@kraftwizard/forms-core/locales', () => {
  throw new Error('not there');
});

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });
const schema = { id: 's', version: '1', fields: [{ id: 'a', name: 'a', type: 'text', props: { required: true } }] };

describe('a language that can’t be loaded', () => {
  it('falls back to English, for a refusal and for a pass', async () => {
    expect((await validateValues(schema, {}, { registry, locale: 'es' })).errors.a).toBe('This field is required');
    expect(await validateValues(schema, { a: 'x' }, { registry, locale: 'fr' })).toMatchObject({ valid: true, values: { a: 'x' } });
  });
});
