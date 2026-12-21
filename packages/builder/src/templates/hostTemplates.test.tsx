// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '../FormBuilder';
import { createBuilderStore } from '../store';
import type { HostTemplate } from './index';

/**
 * The host's own templates in the gallery (F-W3): the Forms tab offered the
 * five built-in starters and nothing else, so a product embedding the
 * designer could not give its users its own starting points.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const intake: HostTemplate = {
  id: 'intake',
  name: 'Patient intake',
  description: 'What reception asks on a first visit.',
  schema: { id: 'intake', version: '1', title: 'Intake', fields: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Full name' } }] },
};

async function openForms(props: Parameters<typeof FormBuilder>[0]) {
  const store = createBuilderStore({ autosave: false });
  render(<FormBuilder store={store} {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Forms' }));
  await screen.findByText('Templates');
  return store;
}

const loadedTitle = (store: ReturnType<typeof createBuilderStore>): FormSchema['title'] => store.getState().schema.title;

describe('<FormBuilder templates>', () => {
  it('shows the host’s templates above the built-in ones, and loads one as one undoable step', async () => {
    const store = await openForms({ templates: [intake] });
    expect(screen.getByRole('heading', { name: 'Your templates' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Starters' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Contact form/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Patient intake/ }));
    expect(loadedTitle(store)).toBe('Intake');
    expect(store.getState().schema.fields.map((f) => f.props?.label)).toEqual(['Full name']);
    act(() => store.getState().undo());
    expect(store.getState().schema.fields).toEqual([]);
  });

  it('shows only the host’s with builtInTemplates={false}', async () => {
    await openForms({ templates: [intake], builtInTemplates: false });
    expect(screen.getByRole('button', { name: /Patient intake/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Contact form/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Your templates' })).toBeNull();
  });

  it('fetches them with a function, once, and offers to try again when that fails', async () => {
    const fetchTemplates = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([intake]);
    await openForms({ templates: fetchTemplates });
    expect(await screen.findByRole('alert')).toHaveTextContent('The templates could not be loaded.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: /Patient intake/ })).toBeInTheDocument();
    expect(fetchTemplates).toHaveBeenCalledTimes(2);
  });
});
