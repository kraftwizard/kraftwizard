// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { KraftForm, registerFieldType } from '../index';
import type { FieldComponentProps, FormSchema } from '../types/schema';

/**
 * Spanish and French load on first use. The main entry carries English only;
 * the first form that asks for another of core's languages fetches
 * `@kraftwizard/forms-core/locales` and reads it once it arrives. A form in
 * English never fetches it.
 */

const fetched = vi.hoisted(() => ({ count: 0 }));
vi.mock('@kraftwizard/forms-core/locales', async (importOriginal) => {
  fetched.count += 1;
  return importOriginal();
});

function Input(props: FieldComponentProps) {
  return <input aria-label={String(props.field.props?.label)} value={String(props.value ?? '')} onChange={(e) => props.onChange(e.target.value)} />;
}
beforeAll(() => registerFieldType({ type: 'plain', component: Input, label: 'Plain', defaultValue: '' }));
afterEach(cleanup);

const schema: FormSchema = { id: 'lazy', version: '1', fields: [{ id: 'name', name: 'name', type: 'plain', props: { label: 'Name' } }] };

describe('a form’s language, when it loads on first use', () => {
  it('in English, fetches nothing', async () => {
    render(<KraftForm schema={schema} />);
    expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetched.count).toBe(0);
  });

  it('in Spanish, shows English until the Spanish arrives, then Spanish', async () => {
    render(<KraftForm schema={schema} locale="es" />);
    // The first paint, before the pack is here.
    expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeTruthy());
    expect(fetched.count).toBe(1);

    // Another form in French needs no second fetch: both came together.
    render(<KraftForm schema={schema} locale="fr" />);
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeTruthy();
    expect(fetched.count).toBe(1);
  });
});
