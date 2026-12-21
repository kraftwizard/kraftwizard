// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '../FormBuilder';
import { createBuilderStore } from '../store';

/**
 * A controlled document's details in the form's settings (AI-P0): the schema
 * holds `document`, and the designer had no way to write it.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const form: FormSchema = { id: 'doc', version: '1', fields: [] };

async function open(schema = form) {
  const store = createBuilderStore({ autosave: false });
  render(<FormBuilder store={store} initialSchema={schema} />);
  await screen.findByLabelText('Document number');
  return store;
}

describe('the form’s document details', () => {
  it('write schema.document, one undoable change a value', async () => {
    const store = await open();
    fireEvent.change(screen.getByLabelText('Document number'), { target: { value: 'QF-12' } });
    fireEvent.change(screen.getByLabelText('Revision'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Issued'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Header'), { target: { value: 'Calibration report' } });
    fireEvent.change(screen.getByLabelText('Footer'), { target: { value: 'Controlled copy' } });
    expect(store.getState().schema.document).toEqual({ number: 'QF-12', revision: '3', issued: '2026-11-01', header: 'Calibration report', footer: 'Controlled copy' });
    act(() => store.getState().undo());
    expect(store.getState().schema.document).toEqual({ number: 'QF-12', revision: '3', issued: '2026-11-01', header: 'Calibration report' });
  });

  it('remove each key as it empties, and the whole key with the last', async () => {
    const store = await open({ ...form, document: { number: 'QF-12', revision: '3' } });
    expect(screen.getByLabelText('Revision')).toHaveValue('3');
    fireEvent.change(screen.getByLabelText('Revision'), { target: { value: '' } });
    expect(store.getState().schema.document).toEqual({ number: 'QF-12' });
    fireEvent.change(screen.getByLabelText('Document number'), { target: { value: '' } });
    expect('document' in store.getState().schema).toBe(false);
  });
});
