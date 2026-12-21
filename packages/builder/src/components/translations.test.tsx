// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '../FormBuilder';
import { createBuilderStore } from '../store';

/**
 * The form's text in other languages (F-W3): core reads a field's
 * `translations` and the form's `settings.translations` for the form's
 * locale; the designer had no way to write them.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const size: FieldDefinition = {
  id: 's',
  name: 'size',
  type: 'select',
  props: { label: 'Size', placeholder: 'Pick one', options: [{ value: 1, label: 'Small' }, { value: 2, label: 'Large' }] },
  validation: [{ type: 'required', message: 'Choose a size' }],
};
const form: FormSchema = {
  id: 'shop',
  version: '1',
  title: 'Order',
  fields: [size, { id: 'n', name: 'note', type: 'text', props: { label: 'Note' } }],
};

/** The designer with the size field's Translate tab open, translating into `tag`. */
async function translate(schema: FormSchema = form, tag = 'es', select: string | null = 's') {
  const store = createBuilderStore({ autosave: false });
  render(<FormBuilder store={store} initialSchema={schema} />);
  if (select) {
    act(() => store.getState().selectField(select));
    fireEvent.click(screen.getByRole('tab', { name: 'Translate' }));
  }
  fireEvent.change(await screen.findByLabelText('Add a language'), { target: { value: tag } });
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  const panel = screen.getByText('Translations').parentElement!;
  return { store, panel, input: (name: string) => within(panel).getByLabelText(name) as HTMLInputElement };
}

const field = (store: ReturnType<typeof createBuilderStore>, id = 's') => store.getState().schema.fields.find((f) => f.id === id)!;

describe('translating a field', () => {
  it('writes exactly core’s shape, and takes away what is cleared', async () => {
    const { store, input } = await translate();
    fireEvent.change(input('Label'), { target: { value: 'Talla' } });
    fireEvent.change(input('Placeholder'), { target: { value: 'Elija una' } });
    fireEvent.change(input('Small'), { target: { value: 'Pequeña' } });
    fireEvent.change(input('Required'), { target: { value: 'Elija una talla' } });
    expect(field(store).translations).toEqual({
      es: { label: 'Talla', placeholder: 'Elija una', options: { '1': 'Pequeña' }, messages: { required: 'Elija una talla' } },
    });

    // Cleared: the key goes, then the group, the entry and the whole table.
    fireEvent.change(input('Small'), { target: { value: '' } });
    fireEvent.change(input('Placeholder'), { target: { value: '' } });
    expect(field(store).translations).toEqual({ es: { label: 'Talla', messages: { required: 'Elija una talla' } } });
    fireEvent.change(input('Label'), { target: { value: '' } });
    fireEvent.change(input('Required'), { target: { value: '' } });
    expect('translations' in field(store)).toBe(false);
  });

  it('marks what is not translated, and counts it for the field and the form', async () => {
    const { panel, input } = await translate();
    // Label, placeholder, two options and a message here; Note's label and the title elsewhere.
    expect(within(panel).getByText('5 strings in this field are not translated.')).toBeInTheDocument();
    expect(within(panel).getByText(/^7 strings in the form are not in Spanish yet\.$/)).toBeInTheDocument();
    expect(input('Label')).toHaveAttribute('placeholder', 'Size');
    expect(input('Label')).toHaveAccessibleDescription('Not translated: “Size”');

    fireEvent.change(input('Label'), { target: { value: 'Talla' } });
    expect(input('Label')).not.toHaveAccessibleDescription(/Not translated/);
    expect(within(panel).getByText('4 strings in this field are not translated.')).toBeInTheDocument();
    expect(within(panel).getByText(/^6 strings in the form/)).toBeInTheDocument();
  });

  it('is one change to undo, and writes nothing for a language with no text', async () => {
    const { store, input } = await translate(form, 'fr');
    expect(field(store).translations).toBeUndefined();
    fireEvent.change(input('Label'), { target: { value: 'Taille' } });
    act(() => store.getState().undo());
    expect(field(store).translations).toBeUndefined();
  });
});

describe('what is offered for translation (QA)', () => {
  it('is words: never a pattern, a mask, a code, an address or a size', async () => {
    // The Translate tab offered "Pattern (regex)": a translated regex no longer
    // matches, and a translated mask, currency or link no longer works.
    const schema: FormSchema = {
      id: 'qa',
      version: '1',
      fields: [
        { id: 't', name: 'code', type: 'text', props: { label: 'Code', pattern: '^[A-Z]{3}$', unit: 'mm' } },
        { id: 'p', name: 'phone', type: 'patternFormat', props: { label: 'Phone', format: '(###) ###-####', mask: '_' } },
        { id: 'i', type: 'image', props: { label: 'Logo', src: 'https://example.com/logo.png', alt: 'Our logo', width: '200px' } },
        { id: 'm', name: 'money', type: 'numberFormat', props: { label: 'Price', format: 'currency', currency: 'USD', locale: 'en-US' } },
      ],
    };
    const names = async (id: string) => {
      cleanup();
      const { panel } = await translate(schema, 'es', id);
      return within(panel).getAllByRole('textbox').map((box) => box.getAttribute('title') ?? '').filter(Boolean);
    };
    const offered = [...(await names('t')), ...(await names('p')), ...(await names('i')), ...(await names('m'))].join(' | ');
    for (const word of ['Label', 'Unit', 'Alt text']) expect(offered).toMatch(new RegExp(`\\b${word}\\b`));
    for (const code of ['Pattern', 'Mask', 'Image URL', 'Width', 'Currency', 'Number locale']) expect(offered).not.toMatch(new RegExp(`^${code}| ${code}`));
  });
});

describe('translating the form', () => {
  it('writes its title and description under settings.translations', async () => {
    const { store, input } = await translate({ ...form, description: 'Pick your size' }, 'es', null);
    fireEvent.change(input('Title'), { target: { value: 'Pedido' } });
    fireEvent.change(input('Description'), { target: { value: 'Elija su talla' } });
    expect(store.getState().schema.settings?.translations).toEqual({ es: { title: 'Pedido', description: 'Elija su talla' } });
    fireEvent.change(input('Title'), { target: { value: '' } });
    fireEvent.change(input('Description'), { target: { value: '' } });
    expect('translations' in (store.getState().schema.settings ?? {})).toBe(false);
  });
});

describe('a translated form', () => {
  it('shows its translation in Preview once its locale is set', async () => {
    const translated: FormSchema = {
      ...form,
      settings: { locale: 'es', translations: { es: { title: 'Pedido' } } },
      fields: [{ ...size, translations: { es: { label: 'Talla' } } }],
    };
    const store = createBuilderStore({ autosave: false });
    render(<FormBuilder store={store} initialSchema={translated} />);
    fireEvent.click(screen.getByRole('button', { name: /^Preview/ }));
    const preview = await screen.findByRole('dialog');
    expect(within(preview).getAllByText('Talla').length).toBeGreaterThan(0);
    expect(within(preview).queryByText('Size')).toBeNull();
  });
});
