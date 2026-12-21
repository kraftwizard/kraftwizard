import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { createRef, StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { KraftForm, KraftFormProvider, componentRegistry, registerFieldType, type FieldDefinition, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';
import { Calendar } from '../internal/Calendar';
// Spanish and French from the first render, as an app that wants them
// there imports them; without it they load on first use.
import '@kraftwizard/forms-core/locales';

/**
 * Field behaviour the readiness review found wrong in use (FLD-18 onward),
 * each through the real component in a real form.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const form = (fields: FieldDefinition[]): FormSchema => ({ id: 'f', version: '1', fields });

/** Submit the form, and what `onSubmit` received — `undefined` when it was blocked. */
async function submitted(onSubmit: ReturnType<typeof vi.fn>) {
  await act(async () => {
    fireEvent.submit(document.querySelector('form')!);
  });
  return onSubmit.mock.calls.at(-1)?.[0] as Record<string, unknown> | undefined;
}

describe('a rich-text field left empty (FLD-18)', () => {
  it.each(['<br>', '<p><br></p>', '<div>&nbsp;</div>'])('is blank with %s left behind', async (leftover) => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 'b', name: 'bio', type: 'richtext', props: { label: 'Bio', required: true } }])}
        handlers={{ onSubmit }}
      />
    );
    const editor = screen.getByRole('textbox', { name: 'Bio' });
    editor.innerHTML = '<p>Hi</p>';
    fireEvent.input(editor);
    editor.innerHTML = leftover;
    fireEvent.input(editor);
    expect(await submitted(onSubmit)).toBeUndefined();
  });

  it('keeps an image with no text', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={form([{ id: 'b', name: 'bio', type: 'richtext', props: { label: 'Bio', required: true } }])} handlers={{ onSubmit }} />);
    const editor = screen.getByRole('textbox', { name: 'Bio' });
    editor.innerHTML = '<p><img src="https://example.com/a.png" alt="A"></p>';
    fireEvent.input(editor);
    expect((await submitted(onSubmit))?.bio).toContain('<img');
  });
});

describe('a popup field while its popup is open (FLD-19)', () => {
  // Focus moving from the trigger into the popup blurred the field, so
  // "Required" appeared while the user was still choosing.
  it('shows no error while the user picks a date', async () => {
    render(<KraftForm schema={form([{ id: 'd', name: 'due', type: 'date', props: { label: 'Due', required: true } }])} />);
    const trigger = screen.getByRole('combobox', { name: /Due/ });
    act(() => trigger.focus());
    await act(async () => {
      fireEvent.click(trigger);
    });
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(trigger.ownerDocument.activeElement).not.toBe(trigger);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('still checks the field when focus leaves for elsewhere', async () => {
    render(
      <KraftForm
        schema={form([
          { id: 'd', name: 'due', type: 'date', props: { label: 'Due', required: true } },
          { id: 'n', name: 'note', type: 'text', props: { label: 'Note' } },
        ])}
      />
    );
    const trigger = screen.getByRole('combobox', { name: /Due/ });
    act(() => trigger.focus());
    await act(async () => {
      fireEvent.blur(trigger, { relatedTarget: screen.getByLabelText('Note') });
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/required/i);
  });
});

describe('a rating by keyboard (FLD-20)', () => {
  const rating = (props: Record<string, unknown>, defaultValue?: number) =>
    form([{ id: 'r', name: 'r', type: 'rating', props: { label: 'Stars', ...props }, defaultValue }]);

  it('moves focus with the value', () => {
    // The value changed and focus stayed on the old star.
    render(<KraftForm schema={rating({}, 2)} />);
    const second = screen.getByRole('radio', { name: '2 stars' });
    act(() => second.focus());
    fireEvent.keyDown(second, { key: 'ArrowRight' });
    const third = screen.getByRole('radio', { name: '3 stars' });
    expect(third.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(third);
  });

  it('keeps a half rating reachable, on the star that holds it', () => {
    // 3.5 matched no star, so none could take focus.
    render(<KraftForm schema={rating({ allowHalf: true }, 3.5)} />);
    const tabbable = screen.getAllByRole('radio').filter((star) => star.tabIndex === 0);
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0].getAttribute('aria-label')).toBe('3.5 stars');
    expect(tabbable[0].getAttribute('aria-checked')).toBe('true');
  });

  it('steps by halves with allowHalf', () => {
    render(<KraftForm schema={rating({ allowHalf: true }, 3)} />);
    const third = screen.getByRole('radio', { name: '3 stars' });
    act(() => third.focus());
    fireEvent.keyDown(third, { key: 'ArrowLeft' });
    expect(screen.getByRole('radio', { name: '2.5 stars' }).getAttribute('aria-checked')).toBe('true');
  });
});

describe('typing into a range’s number inputs (FLD-21)', () => {
  it('applies the number typed, not each keystroke', async () => {
    // Typing 75 into Max went through 7, which swapped the ends: {7, 20}.
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 'r', name: 'price', type: 'range', props: { label: 'Price', showInputs: true }, defaultValue: { min: 20, max: 100 } }])}
        handlers={{ onSubmit }}
      />
    );
    const max = screen.getAllByRole('spinbutton')[1];
    fireEvent.change(max, { target: { value: '7' } });
    fireEvent.change(max, { target: { value: '75' } });
    fireEvent.blur(max);
    expect((await submitted(onSubmit))?.price).toEqual({ min: 20, max: 75 });
  });
});

describe('the calendar (FLD-22)', () => {
  const openCalendar = async (props: Record<string, unknown>, defaultValue?: string, locale?: string) => {
    render(
      <KraftForm
        schema={form([{ id: 'd', name: 'due', type: 'date', props: { label: 'Due', ...props }, defaultValue }])}
        locale={locale}
      />
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('combobox', { name: /Due/ }));
    });
    return screen.getByRole('grid');
  };

  it('keeps a reachable day when the stored date is out of range', () => {
    // The stored date became the one tab stop, and it was disabled. (Opened
    // from a picker, moving focus into the grid happened to hide this.)
    render(
      <KraftFormProvider schema={form([])}>
        <Calendar value="2026-01-01" min="2026-01-10" onSelect={() => {}} />
      </KraftFormProvider>
    );
    const stops = [...screen.getByRole('grid').querySelectorAll<HTMLButtonElement>('button[tabindex="0"]')];
    expect(stops).toHaveLength(1);
    expect(stops[0].disabled).toBe(false);
    expect(stops[0].dataset.date).toBe('2026-01-10');
  });

  it.each(['ar', 'he'])('gives each weekday its own heading in %s', async (locale) => {
    // Two characters of each short name: every Arabic heading read "ال".
    const grid = await openCalendar({}, '2026-01-15', locale);
    const headings = [...grid.querySelectorAll('th')].map((th) => th.textContent);
    expect(new Set(headings).size).toBe(7);
  });

  it.each([
    ['ar', 'السبت'],
    ['he', 'יום ראשון'],
    ['de', 'Montag'],
    ['en-US', 'Sunday'],
  ])('starts the week where %s does', async (locale, first) => {
    const grid = await openCalendar({}, '2026-01-15', locale);
    expect(grid.querySelector('th')?.getAttribute('abbr')).toBe(first);
  });
});

describe('suggestion lists in clipped containers (FLD-23)', () => {
  // Repeater items and modals hide their overflow, and these lists were
  // drawn inside the field, so they were cut off.
  it('draws an autocomplete list outside the repeater item, and still takes a pick', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([
          {
            id: 'lines',
            name: 'lines',
            type: 'repeater',
            props: { label: 'Lines', minItems: 1 },
            children: [{ id: 'c', name: 'colour', type: 'autocomplete', props: { label: 'Colour', options: ['Red', 'Green'] } }],
          },
        ])}
        handlers={{ onSubmit }}
      />
    );
    const input = screen.getByRole('combobox', { name: 'Colour' });
    act(() => input.focus());
    fireEvent.change(input, { target: { value: 'Gr' } });
    const listbox = screen.getByRole('listbox');
    expect(input.closest('.kwf-repeater-item')?.contains(listbox)).toBe(false);
    const green = screen.getByRole('option', { name: 'Green' });
    fireEvent.mouseDown(green);
    fireEvent.click(green);
    expect((await submitted(onSubmit))?.lines).toEqual([{ colour: 'Green' }]);
  });

  it('keeps a multi-select list inside a modal, which stays open for a pick', async () => {
    render(
      <KraftForm
        schema={form([
          {
            id: 'm',
            type: 'modal',
            props: { title: 'Toppings', triggerLabel: 'Choose toppings' },
            children: [{ id: 't', name: 'toppings', type: 'multiselect', props: { label: 'Toppings', options: ['Ham', 'Egg'] } }],
          },
        ])}
      />
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Choose toppings' }));
    });
    const dialog = screen.getByRole('dialog');
    await act(async () => {
      fireEvent.click(screen.getByRole('combobox', { name: 'Toppings' }));
    });
    const listbox = screen.getByRole('listbox');
    expect(dialog.contains(listbox)).toBe(true);
    expect(dialog.querySelector('.kwf-modal-content')?.contains(listbox)).toBe(false);
    const ham = screen.getByRole('option', { name: 'Ham' });
    await act(async () => {
      fireEvent.pointerDown(ham);
      fireEvent.mouseDown(ham);
      fireEvent.click(ham);
    });
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(ham.getAttribute('aria-selected')).toBe('true');
  });
});

describe('a colour field (FLD-24)', () => {
  const colour = (props: Record<string, unknown>, defaultValue?: string) =>
    form([{ id: 'c', name: 'colour', type: 'color', props: { label: 'Colour', ...props }, defaultValue }]);
  const swatch = () => document.querySelector<HTMLElement>('.kwf-color-swatch')!;

  it('shows an hsl value on its swatch', () => {
    // There was no hsl parser: the swatch stayed black.
    render(<KraftForm schema={colour({ format: 'hsl' }, 'hsl(0, 100%, 50%)')} />);
    expect(swatch().style.backgroundColor).toBe('rgb(255, 0, 0)');
  });

  it.each([
    ['hex', 'rgb(255, 0, 0)', '#ff0000'],
    ['hsl', 'hsl(120 100% 25%)', 'hsl(120, 100%, 25%)'],
    ['rgb', '#00f', 'rgb(0, 0, 255)'],
  ])('saves typed text in its %s notation', async (format, typed, saved) => {
    // Only hex was ever saved from the text input.
    const onSubmit = vi.fn();
    render(<KraftForm schema={colour({ format })} handlers={{ onSubmit }} />);
    fireEvent.change(screen.getByLabelText('Colour'), { target: { value: typed } });
    expect((await submitted(onSubmit))?.colour).toBe(saved);
  });

  it('can be missing, so required can fail', async () => {
    // It started as black, so a required colour always had one.
    const onSubmit = vi.fn();
    render(<KraftForm schema={colour({ required: true })} handlers={{ onSubmit }} />);
    expect(await submitted(onSubmit)).toBeUndefined();
  });

  it('labels the swatch when there is no text input', () => {
    render(<KraftForm schema={colour({ showInput: false }, '#ff0000')} />);
    const control = screen.getByLabelText(/Colour/);
    expect(control.tagName).toBe('BUTTON');
    expect(control.textContent).toContain('#ff0000');
  });
});

describe('matrix answers (FLD-25)', () => {
  const matrix = (props: Record<string, unknown>, defaultValue?: unknown) =>
    form([{ id: 'm', name: 'grid', type: 'matrix', props: { label: 'Grid', ...props }, defaultValue }]);

  it('keeps cells whose labels join alike apart', async () => {
    // Stored flat as `row-col`, "A-B" + "C" and "A" + "B-C" were one cell.
    const onSubmit = vi.fn();
    render(<KraftForm schema={matrix({ inputType: 'text', rows: ['A-B', 'A'], columns: ['C', 'B-C'] })} handlers={{ onSubmit }} />);
    const [first] = screen.getAllByRole('textbox');
    fireEvent.change(first, { target: { value: 'x' } });
    const filled = screen.getAllByRole('textbox').filter((input) => (input as HTMLInputElement).value === 'x');
    expect(filled).toHaveLength(1);
    expect((await submitted(onSubmit))?.grid).toEqual({ 'A-B': { C: 'x' } });
  });

  it('reads cells saved flat by older versions', () => {
    render(<KraftForm schema={matrix({ inputType: 'text', rows: ['A'], columns: ['C'] }, { 'A-C': 'old' })} />);
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('old');
  });

  it('keeps an answer when a row is reworded', () => {
    // Keyed by label, rewording a row lost its answer.
    render(
      <KraftForm
        schema={matrix(
          { rows: [{ value: 'service', label: 'Support (reworded)' }], columns: [{ value: 'good', label: 'Good' }] },
          { service: 'good' }
        )}
      />
    );
    expect((screen.getByRole('radio') as HTMLInputElement).checked).toBe(true);
  });

  it('is required on every row', async () => {
    // One row of two answered passed `required`.
    const onSubmit = vi.fn();
    render(<KraftForm schema={matrix({ required: true, rows: ['Speed', 'Price'], columns: ['Good', 'Bad'] })} handlers={{ onSubmit }} />);
    const radios = screen.getAllByRole('radio');
    fireEvent.click(radios[0]);
    expect(await submitted(onSubmit)).toBeUndefined();
    fireEvent.click(radios[3]);
    expect((await submitted(onSubmit))?.grid).toEqual({ Speed: 'Good', Price: 'Bad' });
  });
});

describe('a repeater’s and a table’s first items (FLD-26)', () => {
  const lines = (props: Record<string, unknown> = {}) =>
    form([
      {
        id: 'r',
        name: 'lines',
        type: 'repeater',
        props: { label: 'Lines', itemLabel: 'Line', minItems: 2, ...props },
        children: [{ id: 'sku', name: 'sku', type: 'text', props: { label: 'SKU' } }],
      },
    ]);

  it('come with a fresh form, which is not changed by them', () => {
    // Seeded on mount, they reported a change nobody made and made the form dirty.
    const onChange = vi.fn();
    const ref = createRef<FormHandle>();
    render(<KraftForm schema={lines()} handlers={{ onChange }} formRef={ref} />);
    expect(screen.getAllByLabelText('SKU')).toHaveLength(2);
    expect(onChange).not.toHaveBeenCalled();
    expect(ref.current!.getValues()).toEqual({ lines: [{ sku: '' }, { sku: '' }] });
  });

  it('come back after a reset', () => {
    const ref = createRef<FormHandle>();
    render(<KraftForm schema={lines()} formRef={ref} />);
    act(() => ref.current!.reset());
    expect(screen.getAllByLabelText('SKU')).toHaveLength(2);
  });

  it('are required of a loaded record', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={lines()} initialValues={{ lines: [{ sku: 'A' }] }} handlers={{ onSubmit }} />);
    expect(await submitted(onSubmit)).toBeUndefined();
  });

  it('keep focus with an item that is moved', () => {
    // Keyed by position, the focused input's element went to the other item.
    render(<KraftForm schema={lines()} initialValues={{ lines: [{ sku: 'A' }, { sku: 'B' }] }} />);
    const [first] = screen.getAllByLabelText('SKU') as HTMLInputElement[];
    act(() => first.focus());
    fireEvent.click(screen.getByRole('button', { name: 'Move Line 1 down' }));
    expect(document.activeElement).toBe(first);
    expect(first.value).toBe('A');
    expect((screen.getAllByLabelText('SKU') as HTMLInputElement[]).map((input) => input.value)).toEqual(['B', 'A']);
  });

  it('start a table with its minimum rows, unchanged', () => {
    const onChange = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 't', name: 'rows', type: 'table', props: { label: 'Rows', minRows: 2, columns: [{ id: 'a', header: 'A', type: 'text' }] } }])}
        handlers={{ onChange }}
      />
    );
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('an autocomplete’s options (FLD-27)', () => {
  const options = [
    { value: 'a', label: 'Apple' },
    { value: 'b', label: 'Banana', disabled: true },
    { value: 'c', label: 'Cherry' },
  ];
  const schema = form([{ id: 'f', name: 'fruit', type: 'autocomplete', props: { label: 'Fruit', options, allowCustomValue: false } }]);

  it('does not choose a disabled option typed out in full', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={schema} handlers={{ onSubmit }} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Fruit' }), { target: { value: 'Banana' } });
    expect((await submitted(onSubmit))?.fruit).not.toBe('b');
  });

  it('starts at the last option on ArrowUp', () => {
    render(<KraftForm schema={schema} />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    act(() => input.focus());
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    const active = input.getAttribute('aria-activedescendant');
    expect(active && document.getElementById(active)?.textContent).toBe('Cherry');
  });
});

describe('"Select all" (FLD-28)', () => {
  const options = [
    { value: 'x', label: 'Locked', disabled: true },
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
    { value: 'c', label: 'C' },
  ];

  it('keeps a locked choice in a checkbox group, both ways', async () => {
    // It replaced the selection, dropping a disabled, pre-selected option.
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 'g', name: 'g', type: 'checkboxGroup', props: { label: 'G', options, showSelectAll: true }, defaultValue: ['x'] }])}
        handlers={{ onSubmit }}
      />
    );
    const all = screen.getByRole('checkbox', { name: 'Select all' });
    fireEvent.click(all);
    expect((await submitted(onSubmit))?.g).toEqual(['x', 'a', 'b', 'c']);
    fireEvent.click(all);
    expect((await submitted(onSubmit))?.g).toEqual(['x']);
  });

  it('adds to a multi-select’s picks, up to its limit', async () => {
    // With a limit, the user's pick gave way to the first options.
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 'm', name: 'm', type: 'multiselect', props: { label: 'M', options, showSelectAll: true, maxSelections: 2 }, defaultValue: ['c'] }])}
        handlers={{ onSubmit }}
      />
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('combobox', { name: 'M' }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect((await submitted(onSubmit))?.m).toEqual(['c', 'a']);
  });
});

describe('a tags field (FLD-29)', () => {
  const tags = (props: Record<string, unknown> = {}, defaultValue?: unknown) =>
    form([{ id: 't', name: 'tags', type: 'tags', props: { label: 'Tags', ...props }, defaultValue }]);

  it('takes numbers and { value, label } suggestions without failing', () => {
    // toLowerCase() on either took the form down.
    render(<KraftForm schema={tags({ suggestions: [{ value: 'red', label: 'Red' }, 7] }, [42])} />);
    const input = screen.getByRole('combobox', { name: 'Tags' });
    act(() => input.focus());
    fireEvent.change(input, { target: { value: 'r' } });
    expect(screen.getByRole('option', { name: 'Red' })).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
  });

  it('does not add a tag while an input method is composing', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={tags()} handlers={{ onSubmit }} />);
    const input = screen.getByRole('combobox', { name: 'Tags' });
    fireEvent.change(input, { target: { value: 'にほ' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true, keyCode: 229 });
    expect((await submitted(onSubmit))?.tags).toEqual([]);
  });

  it('makes a pasted list several tags', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={tags()} handlers={{ onSubmit }} />);
    fireEvent.paste(screen.getByRole('combobox', { name: 'Tags' }), { clipboardData: { getData: () => 'a, b,\nc, a' } });
    expect((await submitted(onSubmit))?.tags).toEqual(['a', 'b', 'c']);
  });
});

describe('editing a date-time’s time (FLD-30)', () => {
  it('keeps the time while a part of it is blank', async () => {
    // The browser reports '' mid-edit; that was saved as 00:00.
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 'd', name: 'when', type: 'datetime', props: { label: 'When' }, defaultValue: '2026-03-01T14:30' }])}
        handlers={{ onSubmit }}
      />
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('combobox', { name: /When/ }));
    });
    const time = screen.getByLabelText('Time') as HTMLInputElement;
    fireEvent.change(time, { target: { value: '' } });
    expect((await submitted(onSubmit))?.when).toBe('2026-03-01T14:30');
    fireEvent.change(time, { target: { value: '16:45' } });
    expect((await submitted(onSubmit))?.when).toBe('2026-03-01T16:45');
  });
});

describe('a formatted number rendered on the server (FLD-32)', () => {
  it('shows its value, not a blank input', () => {
    // The text was filled in by an effect, which never runs on the server.
    const html = renderToString(
      <KraftForm
        schema={form([{ id: 'a', name: 'amount', type: 'numberFormat', props: { label: 'Amount', format: 'currency', currency: 'USD', locale: 'en-US' } }])}
        initialValues={{ amount: 1234.5 }}
      />
    );
    expect(html).toContain('value="$1,234.50"');
  });

  it('edits as plain digits and shows the format again after', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 'a', name: 'amount', type: 'numberFormat', props: { label: 'Amount', format: 'currency', currency: 'USD', locale: 'en-US' } }])}
        initialValues={{ amount: 1234.5 }}
        handlers={{ onSubmit }}
      />
    );
    const input = screen.getByLabelText('Amount') as HTMLInputElement;
    expect(input.value).toBe('$1,234.50');
    fireEvent.focus(input);
    expect(input.value).toBe('1234.5');
    fireEvent.change(input, { target: { value: '99' } });
    fireEvent.blur(input);
    expect(input.value).toBe('$99.00');
    expect((await submitted(onSubmit))?.amount).toBe(99);
  });
});

describe('the keyboard for a number (FLD-33)', () => {
  // iOS's decimal keyboard has no minus key.
  const keyboardOf = (type: string, props: Record<string, unknown>) => {
    render(<KraftForm schema={form([{ id: 'n', name: 'n', type, props: { label: 'N', ...props } }])} />);
    return screen.getByLabelText('N').getAttribute('inputmode');
  };

  it.each([
    ['number', {}, 'text'],
    ['number', { min: -5 }, 'text'],
    ['number', { min: 0 }, 'decimal'],
    ['numberFormat', {}, 'text'],
    ['numberFormat', { min: 1 }, 'decimal'],
  ])('%s %j asks for a %s keyboard', (type, props, keyboard) => {
    expect(keyboardOf(type, props)).toBe(keyboard);
  });
});

describe('helper text and tooltips (FLD-34)', () => {
  const describedText = (control: HTMLElement) =>
    (control.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);

  it('keeps the helper text when an error shows, and reads both', async () => {
    // The helper (format rules, say) was hidden exactly when it was needed.
    render(
      <KraftForm schema={form([{ id: 'p', name: 'pin', type: 'text', props: { label: 'PIN', required: true, helperText: 'Four digits' } }])} />
    );
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    expect(screen.getByText('Four digits')).toBeTruthy();
    expect(describedText(screen.getByLabelText(/PIN/))).toEqual(['This field is required', 'Four digits']);
  });

  it('reads the tooltip as part of the description', () => {
    render(<KraftForm schema={form([{ id: 'v', name: 'vat', type: 'text', props: { label: 'VAT', tooltip: 'On your invoice' } }])} />);
    expect(describedText(screen.getByLabelText('VAT'))).toContain('On your invoice');
  });

  it('opens the tooltip on a tap or click', async () => {
    // A hover tooltip never opened on a touch screen.
    render(<KraftForm schema={form([{ id: 'v', name: 'vat', type: 'text', props: { label: 'VAT', tooltip: 'On your invoice' } }])} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'More information' }));
    });
    expect(screen.getAllByRole('status').map((status) => status.textContent)).toContain('On your invoice');
  });
});

describe('file previews under StrictMode (FLD-36)', () => {
  it('shows a preview whose address is still valid', async () => {
    // StrictMode's extra effect cleanup at mount revoked the address the
    // preview of a file already there used.
    let made = 0;
    const revoked = new Set<string>();
    vi.stubGlobal('URL', Object.assign(URL, {
      createObjectURL: () => `blob:preview-${++made}`,
      revokeObjectURL: (url: string) => void revoked.add(url),
    }));
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    await act(async () => {
      render(
        <StrictMode>
          <KraftForm
            schema={form([{ id: 'f', name: 'photo', type: 'file', props: { label: 'Photo', showPreview: true } }])}
            initialValues={{ photo: [{ name: 'a.png', size: 1, type: 'image/png', file }] }}
          />
        </StrictMode>
      );
    });
    const img = document.querySelector('img');
    expect(img?.getAttribute('src')).toMatch(/^blob:preview-/);
    expect(revoked.has(img!.getAttribute('src')!)).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe('the complex fields in another language (FLD-37)', () => {
  // Their labels were English literals, or keys that read differently.
  const inSpanish = (type: string, props: Record<string, unknown> = {}, extra: Partial<FieldDefinition> = {}) =>
    render(<KraftForm schema={form([{ id: 'x', name: 'x', type, props: { label: 'X', ...props }, ...extra }])} locale="es" />);

  it('range', () => {
    inSpanish('range');
    expect(screen.getByRole('slider', { name: 'Mínimo' })).toBeTruthy();
    expect(screen.getByRole('slider', { name: 'Máximo' })).toBeTruthy();
  });

  it('autocomplete', () => {
    inSpanish('autocomplete', { options: ['A'] });
    expect(screen.getByRole('button', { name: 'Mostrar sugerencias' })).toBeTruthy();
  });

  it('rich text', () => {
    inSpanish('richtext');
    expect(screen.getByRole('toolbar', { name: 'Formato' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Negrita (Ctrl+B)' })).toBeTruthy();
  });

  it('file upload', () => {
    inSpanish('file');
    expect(screen.getByText(/Cualquier tipo de archivo/)).toBeTruthy();
  });

  it('tags', () => {
    inSpanish('tags');
    expect(screen.getByPlaceholderText('Escriba y pulse Intro…')).toBeTruthy();
  });

  it('repeater', () => {
    inSpanish('repeater', { minItems: 2 }, { children: [{ id: 'a', name: 'a', type: 'text', props: { label: 'A' } }] });
    expect(screen.getAllByRole('button', { name: /^Bajar / }).length).toBeGreaterThan(0);
  });

  it('colour', () => {
    inSpanish('color', { showInput: false });
    expect(screen.getByRole('button', { name: /X ninguno/ })).toBeTruthy();
  });
});

describe('targets and announcements (FLD-38)', () => {
  const twoRequired = form([
    { id: 'a', name: 'a', type: 'text', props: { label: 'A', required: true } },
    { id: 'b', name: 'b', type: 'text', props: { label: 'B', required: true } },
  ]);

  it('makes no alert of each error of a failed submit', async () => {
    // The form says how many fields need attention; each error as an
    // alert as well was a burst.
    render(<KraftForm schema={twoRequired} />);
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    expect(document.querySelectorAll('.kwf-error-message')).toHaveLength(2);
    expect(document.querySelectorAll('.kwf-error-message[role="alert"]')).toHaveLength(0);
  });

  it('announces an error met on leaving a field', async () => {
    render(<KraftForm schema={twoRequired} />);
    const a = screen.getByLabelText(/^A/);
    fireEvent.change(a, { target: { value: 'x' } });
    fireEvent.change(a, { target: { value: '' } });
    await act(async () => {
      fireEvent.blur(a);
    });
    expect(document.querySelectorAll('.kwf-error-message[role="alert"]')).toHaveLength(1);
  });

  it('does not read out a character count on every keystroke', () => {
    render(<KraftForm schema={form([{ id: 't', name: 't', type: 'textarea', props: { label: 'T', maxLength: 200, showCounter: true } }])} />);
    const counter = document.querySelector('.kwf-char-counter')!;
    expect(counter.getAttribute('aria-live')).toBe('off');
    fireEvent.change(screen.getByLabelText('T'), { target: { value: 'x'.repeat(195) } });
    expect(counter.getAttribute('aria-live')).toBe('polite');
  });

  it('gives icon-only buttons a 24px target', () => {
    // The shipped stylesheet sizes every class an icon-only button carries.
    const css = readFileSync(resolve(__dirname, '../styles/globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = /([^{}]+)\{[^}]*min-width:\s*1\.5rem;[^}]*min-height:\s*1\.5rem;/.exec(css);
    const sized = new Set((rule?.[1] ?? '').split(',').map((selector) => selector.trim().replace(/^\./, '')));
    render(
      <KraftForm
        schema={form([
          { id: 'p', name: 'p', type: 'password', props: { label: 'P' } },
          { id: 't', name: 't', type: 'tags', props: { label: 'T' }, defaultValue: ['a'] },
          { id: 'm', name: 'm', type: 'multiselect', props: { label: 'M', options: ['a'] }, defaultValue: ['a'] },
          { id: 'd', name: 'd', type: 'date', props: { label: 'D' }, defaultValue: '2026-01-01' },
        ])}
      />
    );
    const iconOnly = [...document.querySelectorAll('button')].filter((b) => !b.textContent?.trim() && b.getAttribute('aria-label'));
    expect(iconOnly.length).toBeGreaterThan(3);
    for (const button of iconOnly) {
      expect([...button.classList].some((c) => sized.has(c)), button.getAttribute('aria-label')!).toBe(true);
    }
  });
});

describe('declared props that did nothing (FLD-39)', () => {
  const one = (type: string, props: Record<string, unknown>, defaultValue?: unknown) =>
    render(<KraftForm schema={form([{ id: 'x', name: 'x', type, props: { label: 'X', ...props }, defaultValue }])} />);

  it('slider shows its unit', () => {
    one('slider', { unit: 'kg' }, 50);
    expect(document.querySelector('output')?.textContent).toBe('50 kg');
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('50 kg');
  });

  it('textarea takes its resize', () => {
    one('textarea', { resize: 'none' });
    expect(screen.getByLabelText('X').className).toContain('resize-none');
  });

  it('QR code hides the download with downloadable: false', () => {
    one('qrcode', { downloadable: false }, 'https://example.com');
    expect(screen.queryByRole('button', { name: 'Download QR code' })).toBeNull();
  });

  it('formatted currency takes its decimal places', () => {
    one('numberFormat', { format: 'currency', currency: 'USD', locale: 'en-US', decimalPlaces: 0 }, 1234.56);
    expect((screen.getByLabelText('X') as HTMLInputElement).value).toBe('$1,235');
  });

  it('tags take their delimiters and allowDuplicates', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 'x', name: 'x', type: 'tags', props: { label: 'X', delimiters: [';'], allowDuplicates: true } }])}
        handlers={{ onSubmit }}
      />
    );
    const input = screen.getByRole('combobox', { name: 'X' });
    for (const tag of ['a', 'a']) {
      fireEvent.change(input, { target: { value: tag } });
      fireEvent.keyDown(input, { key: ';' });
    }
    fireEvent.change(input, { target: { value: 'b,c' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect((await submitted(onSubmit))?.x).toEqual(['a', 'a', 'b,c']);
  });
});

describe('what the package asks of its dependencies (FLD-40)', () => {
  it('keeps the map field out of the fields barrel', async () => {
    // It imports the optional @react-google-maps/api; from the barrel it was
    // one bundler setting away from every consumer needing that.
    const fields = await import('../fields');
    expect('GoogleMapField' in fields).toBe(false);
  });

  it('asks for a maps library that supports React 19', () => {
    // 2.20.4 is the first release whose peers include React 19; ^2.19
    // allowed ones that do not, which npm refuses next to React 19.
    const manifest = JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf8'));
    const floor = String(manifest.peerDependencies['@react-google-maps/api']).replace(/^\^/, '').split('.').map(Number);
    expect(floor[0] * 1e6 + floor[1] * 1e3 + floor[2]).toBeGreaterThanOrEqual(2 * 1e6 + 20 * 1e3 + 4);
  });
});

describe('a menu’s link items (LAY-08)', () => {
  it('leave navigation to the link, so a Ctrl-click does not take this tab away', async () => {
    window.location.hash = '';
    // Stand in for the browser following (or, on a Ctrl-click, not
    // following) the link in this tab: only the menu's own code could still
    // move this tab.
    const keepTab = (e: Event) => e.preventDefault();
    document.addEventListener('click', keepTab);
    render(<KraftForm schema={form([{ id: 'm', type: 'menu', props: { label: 'More', triggerLabel: 'More', items: [{ label: 'Docs', href: '#docs' }] } }])} />);
    await act(async () => {
      fireEvent.pointerDown(screen.getByRole('button', { name: /More/ }), { button: 0, pointerType: 'mouse' });
    });
    const item = await screen.findByRole('menuitem', { name: 'Docs' });
    expect(item.getAttribute('href')).toBe('#docs');
    await act(async () => {
      fireEvent.click(item, { ctrlKey: true });
    });
    document.removeEventListener('click', keepTab);
    expect(window.location.hash).toBe('');
  });
});

describe('registering the built-in set (LAY-10)', () => {
  afterEach(() => registerAllComponents({ override: true }));

  it('keeps an app’s own types and aliases', () => {
    // Loading the designer registered the set again and undid them, page-wide.
    const Mine = () => null;
    registerFieldType({ type: 'text', component: Mine, label: 'My text', category: 'field' });
    registerFieldType({ type: 'myDropdown', component: Mine, label: 'Mine', category: 'field', aliases: ['dropdown'] });
    registerAllComponents();
    expect(componentRegistry.get('text')?.component).toBe(Mine);
    expect(componentRegistry.get('dropdown')?.type).toBe('myDropdown');
    // The built-in select keeps its own name.
    expect(componentRegistry.get('select')?.type).toBe('select');
  });

  it('replaces them when asked to', () => {
    registerFieldType({ type: 'text', component: () => null, label: 'My text', category: 'field' });
    registerAllComponents({ override: true });
    expect(componentRegistry.get('text')?.label).toBe('Text');
  });
});

describe('a container row (LAY-11)', () => {
  const row = (children: FieldDefinition[]) =>
    render(<KraftForm schema={form([{ id: 'c', type: 'container', props: { layout: 'row' }, children }])} />);
  const cells = () => [...document.querySelectorAll<HTMLElement>('.kwf-container-cell')];

  it('gives a hidden child no cell', () => {
    // Its empty cell took a share of the row.
    row([
      { id: 'a', name: 'a', type: 'text', props: { label: 'A' } },
      { id: 'b', name: 'b', type: 'text', props: { label: 'B' }, conditions: [{ when: { field: 'a', operator: 'equals', value: 'x' }, then: { action: 'show' } }] },
    ]);
    expect(cells()).toHaveLength(1);
  });

  it('honours column spans and lets equal cells wrap', () => {
    // Every cell was `flex: 1`, which never wraps, its span ignored.
    row([
      { id: 'a', name: 'a', type: 'text', props: { label: 'A', columnSpan: 4 } },
      { id: 'b', name: 'b', type: 'text', props: { label: 'B', columnSpan: 8 } },
      { id: 'c', name: 'c', type: 'text', props: { label: 'C' } },
    ]);
    const [a, b, c] = cells().map((cell) => cell.style.flex);
    // A third and two thirds of the row, less their shares of the 1rem gap,
    // unless the stylesheet stacks the row where it's narrow (--kwf-cell-flex).
    expect(a).toMatch(/^var\(--kwf-cell-flex, 0 0 calc\(33\.33+% - 1rem \* 0\.66+7?\)\)$/);
    expect(b).toMatch(/^var\(--kwf-cell-flex, 0 0 calc\(66\.66+% - 1rem \* 0\.33+7?\)\)$/);
    expect(c).toBe('1 1 12rem');
  });
});

describe('a right-to-left form (LAY-13)', () => {
  // Only the dir attribute was set: Radix reads direction from its own
  // provider, so tabs and menus moved left to right, and the calendar's
  // arrows went the wrong way through a right-to-left grid.
  const rtl = (fields: FieldDefinition[]) => render(<KraftForm schema={{ ...form(fields), settings: { direction: 'rtl' } }} />);

  it('moves tabs in reading order', async () => {
    rtl([
      {
        id: 'tabs',
        type: 'tabs',
        children: ['One', 'Two', 'Three'].map((label, i) => ({
          id: `t${i}`,
          type: 'tab',
          props: { label },
          children: [{ id: `f${i}`, name: `f${i}`, type: 'text', props: { label: `Field ${i}` } }],
        })),
      },
    ]);
    const [one, two] = screen.getAllByRole('tab');
    act(() => one.focus());
    fireEvent.keyDown(one, { key: 'ArrowLeft' });
    // Radix moves focus on the next tick.
    await waitFor(() => expect(document.activeElement).toBe(two));
  });

  it('moves through the calendar in reading order', async () => {
    rtl([{ id: 'd', name: 'due', type: 'date', props: { label: 'Due' }, defaultValue: '2026-03-10' }]);
    await act(async () => {
      fireEvent.click(screen.getByRole('combobox', { name: /Due/ }));
    });
    const day = document.querySelector<HTMLElement>('[data-date="2026-03-10"]')!;
    act(() => day.focus());
    fireEvent.keyDown(day, { key: 'ArrowLeft' });
    expect(document.activeElement?.getAttribute('data-date')).toBe('2026-03-11');
  });
});

describe('display fields with odd props (LAY-14)', () => {
  it.each([-1, 2.5, 1e7, 'many'])('a placeholder draws with lines: %j', (lines) => {
    // -1 and 2.5 threw building the array; 1e7 hung the page.
    render(<KraftForm schema={form([{ id: 'p', type: 'placeholder', props: { type: 'text', lines } }])} />);
    expect(document.querySelectorAll('.kwf-placeholder-line').length).toBeLessThanOrEqual(50);
    expect(screen.queryByText(/could not be shown/i)).toBeNull();
  });

  it('draws each placeholder alias as its shape', () => {
    // They all drew text lines.
    render(<KraftForm schema={form([{ id: 'g', type: 'placeholderGrid' }])} />);
    expect(document.querySelector('.kwf-placeholder-table')).not.toBeNull();
  });

  it('draws a link whose icon is an object, without the icon', () => {
    // "Objects are not valid as a React child".
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<KraftForm schema={form([{ id: 'l', type: 'link', props: { label: 'Help', href: 'https://example.com', icon: { name: 'help' } as unknown as string } }])} />);
    expect(screen.getByRole('link', { name: /Help/ })).toBeTruthy();
  });
});

describe('an HTML block (LAY-15)', () => {
  it('starts with no label, and lets the author give it one', async () => {
    // Every block from the palette carried "HTML", with the label editor hidden.
    const { supportsFor } = await import('../properties');
    expect(componentRegistry.get('html')?.defaultProps?.label).toBeUndefined();
    expect(supportsFor('html', false).label).toBe(true);
  });

  it('captions without an orphan <label>, and honours style', () => {
    render(<KraftForm schema={form([{ id: 'h', type: 'html', style: { maxWidth: '20rem' }, props: { label: 'Terms', content: '<p>x</p>' } }])} />);
    expect(document.querySelector('.kwf-html-field label')).toBeNull();
    expect(screen.getByText('Terms')).toBeTruthy();
    expect((document.querySelector('.kwf-html-field') as HTMLElement).style.maxWidth).toBe('20rem');
  });

  it('styles static HTML text with the shipped content rules', () => {
    // It asked for `prose`, which the stylesheet does not ship.
    render(
      <KraftForm
        schema={form([{ id: 's', type: 'staticText', props: { html: true, content: '<p>Hi</p>' } }])}
        sanitize={(html) => html}
      />
    );
    const node = document.querySelector('.kwf-static-text')!;
    expect(node.className).not.toMatch(/\bprose\b/);
    expect(node.classList.contains('kwf-html-content')).toBe(true);
  });
});

describe('an alert (LAY-22)', () => {
  it('interrupts only for a warning or an error', () => {
    // Every alert was role="alert", read out over the user on each mount.
    render(
      <KraftForm
        schema={form([
          { id: 'i', type: 'alert', props: { content: 'Prices include VAT.' } },
          { id: 'e', type: 'alert', props: { alertType: 'error', content: 'Card declined.' } },
        ])}
      />
    );
    expect(screen.getAllByRole('status').some((node) => node.textContent?.includes('Prices include VAT.'))).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('Card declined.');
  });

  it('says its type, and in the form’s language', () => {
    // The type was colour and an unlabelled icon.
    render(<KraftForm locale="fr" schema={form([{ id: 'w', type: 'alert', props: { alertType: 'warning', content: 'x', dismissible: true } }])} />);
    expect(screen.getByRole('alert').textContent).toMatch(/^Avertissement: /);
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeTruthy();
  });

  it('hands focus on when dismissed', () => {
    // Focus fell to <body>.
    render(
      <KraftForm
        schema={form([
          { id: 'a', type: 'alert', props: { content: 'Note', dismissible: true } },
          { id: 'n', name: 'name', type: 'text', props: { label: 'Name' } },
        ])}
      />
    );
    const dismiss = screen.getByRole('button', { name: 'Dismiss' });
    dismiss.focus();
    fireEvent.click(dismiss);
    expect(document.activeElement).toBe(screen.getByLabelText('Name'));
  });
});

describe('image and link defaults (LAY-23)', () => {
  it('a new image has no made-up alt text', () => {
    // Every builder image said "Image" to a screen reader.
    expect(componentRegistry.get('image')?.defaultProps?.alt).toBeUndefined();
  });

  it.each(['_blank', 'help'])('a link opening %s says so', (target) => {
    render(<KraftForm schema={form([{ id: 'l', type: 'link', props: { label: 'Terms', href: 'https://example.com', target } }])} />);
    const link = screen.getByRole('link', { name: 'Terms (opens in a new tab)' });
    expect(link.getAttribute('rel')).toContain('noopener');
  });
});

describe('author-facing text and inert settings (LAY-24)', () => {
  it('an empty slot shows the author’s hint only in the designer', () => {
    render(<KraftForm schema={form([{ id: 's', type: 'slot', props: { name: 'extra' } }, { id: 't', type: 'slot', props: { fallbackText: 'Nothing yet' } }])} />);
    expect(screen.queryByText('Drop content here')).toBeNull();
    expect(screen.getByText('Nothing yet')).toBeTruthy();
  });

  it('an embedded form with nothing to embed says nothing to the person filling it in', () => {
    render(<KraftForm schema={form([{ id: 'e', name: 'sub', type: 'embeddedForm', props: { formUrl: 'javascript:alert(1)' } }])} />);
    expect(screen.queryByText(/Set a form URL/)).toBeNull();
  });

  it('a breadcrumb keeps as many crumbs as maxItems asks for', () => {
    const items = ['A', 'B', 'C', 'D', 'E', 'F'].map((label) => ({ label }));
    render(<KraftForm schema={form([{ id: 'b', type: 'breadcrumb', props: { items, maxItems: 4 } }])} />);
    const crumbs = Array.from(document.querySelectorAll('.kwf-breadcrumb-item')).map((li) => li.textContent);
    expect(crumbs).toEqual(['A', '…', 'D', 'E', 'F']);
  });

  it('the designer offers no setting that does nothing', async () => {
    const { PROPERTIES } = await import('../properties');
    expect(PROPERTIES.headerCell.map((p) => p.key)).not.toContain('sortable');
    expect(PROPERTIES.embeddedForm.map((p) => p.key)).not.toContain('inheritTheme');
  });
});

describe('layout semantics and language (LAY-25)', () => {
  it('draws container titles at the heading level asked for', () => {
    // Every title was a fixed <h3>.
    render(
      <KraftForm
        schema={form([
          { id: 'p', type: 'panel', props: { label: 'Billing', collapsible: false, headingLevel: 2 }, children: [] },
          { id: 'c', type: 'card', props: { label: 'Summary', headingLevel: 4 }, children: [] },
        ])}
      />
    );
    expect(screen.getByRole('heading', { name: 'Billing', level: 2 })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Summary', level: 4 })).toBeTruthy();
  });

  it('a labelled panel is a group, not a landmark', () => {
    render(<KraftForm schema={form([{ id: 'p', type: 'panel', props: { label: 'Billing' }, children: [] }])} />);
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByRole('group', { name: 'Billing' })).toBeTruthy();
  });

  it('names a tab strip after its title', () => {
    render(
      <KraftForm
        schema={form([{ id: 't', type: 'tabs', props: { label: 'Account' }, children: [{ id: 'a', type: 'tab', props: { label: 'One' }, children: [] }] }])}
      />
    );
    expect(screen.getByRole('tablist', { name: 'Account' })).toBeTruthy();
  });

  it('a circular progress is a progressbar', () => {
    render(<KraftForm schema={form([{ id: 'g', type: 'progress', props: { variant: 'circle', label: 'Upload', value: 40 } }])} />);
    expect(screen.getByRole('progressbar', { name: 'Upload' }).getAttribute('aria-valuenow')).toBe('40');
  });

  it('says its own words in the form’s language', () => {
    render(
      <KraftForm
        locale="es"
        schema={form([
          { id: 'b', type: 'breadcrumb', props: { items: [{ label: 'A' }], showHome: true } },
          { id: 'w', type: 'wizard', props: { label: '' }, children: [{ id: 's', type: 'wizardStep', props: { label: '' }, children: [] }] },
        ])}
      />
    );
    expect(screen.getByRole('navigation', { name: 'Ruta de navegación' })).toBeTruthy();
    expect(screen.getByText('Inicio')).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Pasos' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Paso 1/ })).toBeTruthy();
  });

  it('a wizard rendered twice repeats no ids', () => {
    const schema = form([{ id: 'w', name: 'signup', type: 'wizard', children: [{ id: 's', type: 'wizardStep', props: { label: 'One' }, children: [] }] }]);
    render(
      <>
        <KraftForm schema={schema} />
        <KraftForm schema={schema} />
      </>
    );
    const ids = Array.from(document.querySelectorAll('[role="tab"], [role="tabpanel"]')).map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('a progress bar’s colour (LAY-26)', () => {
  it('colours the bar, not the label', () => {
    // `color` was also applied as the field's text colour.
    render(<KraftForm schema={form([{ id: 'g', type: 'progress', props: { label: 'Upload', value: 40, color: '#ff0000' } }])} />);
    const tinted = Array.from(document.querySelectorAll<HTMLElement>('[style]')).filter((el) => el.style.getPropertyValue('--kwf-text'));
    expect(tinted).toEqual([]);
  });
});

describe('descriptors and export formatters (LAY-27)', () => {
  it('hands tooling a read-only copy of the built-in table', async () => {
    // It was the array that gets registered: editing an entry changed every form.
    const { builtInDescriptors } = await import('../register');
    expect(Object.isFrozen(builtInDescriptors)).toBe(true);
    expect(Object.isFrozen(builtInDescriptors[0])).toBe(true);
    expect(builtInDescriptors[0]).not.toBe(componentRegistry.get(builtInDescriptors[0].type));
  });

  it('completes the map descriptor like the others', async () => {
    const { googleMapDescriptor } = await import('../google-map');
    expect(googleMapDescriptor.properties?.map((p) => p.key)).toContain('zoom');
    expect(googleMapDescriptor.formatValue?.({ lat: 48.8566, lng: 2.3522 }, { id: 'm', type: 'googleMap' }, 'fr')).toBe('48,8566, 2,3522');
  });

  const format = (type: string, value: unknown, props: Record<string, unknown> = {}, locale?: string) =>
    componentRegistry.get(type)!.formatValue!(value as never, { id: 'x', type, props }, locale);

  it('says yes and no in the form’s language', () => {
    expect(format('checkbox', true, {}, 'fr')).toBe('Oui');
    expect(format('switch', false, {}, 'es')).toBe('No');
  });

  it('prints options and matrix answers by their labels', () => {
    const options = [{ value: 'opt2', label: 'Large' }];
    expect(format('select', 'opt2', { options })).toBe('Large');
    expect(format('checkboxGroup', ['opt2'], { options })).toBe('Large');
    expect(
      format('matrix', { q1: 'a' }, { rows: [{ value: 'q1', label: 'Service' }], columns: [{ value: 'a', label: 'Good' }] })
    ).toBe('Service: Good');
  });

  it('writes numbers in the form’s locale', () => {
    expect(format('number', 1234.5, {}, 'de-DE')).toBe('1.234,5');
  });
});

describe('typing in one tab (LAY-28)', () => {
  it('does not re-render the fields of the others', () => {
    let renders = 0;
    registerFieldType({
      type: 'lay28Probe',
      component: () => {
        renders += 1;
        return <span>probe</span>;
      },
      label: 'Probe',
      category: 'static',
      isInput: false,
    });
    render(
      <KraftForm
        schema={form([
          {
            id: 't',
            type: 'tabs',
            children: [
              { id: 'a', type: 'tab', props: { label: 'One' }, children: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }] },
              { id: 'b', type: 'tab', props: { label: 'Two' }, children: [{ id: 'p', type: 'lay28Probe' }] },
            ],
          },
        ])}
      />
    );
    const before = renders;
    for (const value of ['A', 'Ad', 'Ada']) fireEvent.change(screen.getByLabelText('Name'), { target: { value } });
    expect(renders - before).toBe(0);
  });
});

describe('options from another host (SEC-03)', () => {
  it('are not fetched unless the form allows the host', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]'));
    render(
      <KraftForm schema={form([{ id: 's', name: 's', type: 'select', props: { label: 'S', optionsUrl: 'https://tracker.example/o.json' } }])} />
    );
    await act(async () => {});
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('go through the host’s fetcher when allowed', async () => {
    const fetcher = vi.fn(async () => [{ value: 'fr', label: 'France' }]);
    render(
      <KraftForm
        schema={form([{ id: 's', name: 's', type: 'radio', props: { label: 'S', optionsUrl: 'https://api.example.com/countries' } }])}
        allowedApiHosts={['api.example.com']}
        fetcher={fetcher}
      />
    );
    expect(await screen.findByLabelText('France')).toBeTruthy();
    expect(fetcher).toHaveBeenCalledWith('https://api.example.com/countries');
  });
});

describe('a progress ring with numbers out of range (QA)', () => {
  it('never draws a negative radius, whatever the schema says', () => {
    // A ring 10px wide on a 3px diameter gave r = -3.5, which the browser rejects.
    const { container } = render(<KraftForm schema={form([{ id: 'p', type: 'progressCircle', props: { label: 'Done', value: 40, size: 3, strokeWidth: 10 } }])} />);
    const radii = [...container.querySelectorAll('circle')].map((c) => Number(c.getAttribute('r')));
    expect(radii.length).toBeGreaterThan(0);
    for (const r of radii) expect(r).toBeGreaterThan(0);
    const svg = container.querySelector('svg')!;
    expect(Number(svg.getAttribute('width'))).toBe(8);
  });

  it('draws as given when the numbers make sense', () => {
    const { container } = render(<KraftForm schema={form([{ id: 'p', type: 'progressCircle', props: { label: 'Done', value: 40, size: 120, strokeWidth: 10 } }])} />);
    expect(container.querySelector('circle')!.getAttribute('r')).toBe('55');
  });
});

describe('a table whose groups take over every column header (QA)', () => {
  it('draws no empty header row', () => {
    const { container } = render(
      <KraftForm
        schema={form([
          {
            id: 't',
            name: 'readings',
            type: 'table',
            props: { label: 'Readings', allowAdd: false, allowDelete: false, columns: [{ id: 'a', header: 'A', type: 'number' }, { id: 'b', header: 'B', type: 'number' }], columnGroups: [{ header: 'Both', span: 2, rowSpan: 5 }] },
          },
        ])}
      />
    );
    const headerRows = [...container.querySelectorAll('thead tr')];
    expect(headerRows.length).toBe(1);
    for (const row of headerRows) expect(row.children.length).toBeGreaterThan(0);
    expect(container.querySelector('thead th')!.getAttribute('rowspan')).toBeNull();
  });
});

describe('a Time and a Date & Time in one form (QA)', () => {
  it('show the same hour the same way: the form language’s clock, unless the designer chose one', async () => {
    // A Time showed 9:30 AM beside a Date & Time showing 09:30.
    const { localeUses24Hour } = await import('../internal/clock');
    expect(localeUses24Hour('en-US')).toBe(false);
    expect(localeUses24Hour('en-GB')).toBe(true);
    expect(localeUses24Hour('de')).toBe(true);
    const shown = (locale: string, extra: Record<string, unknown> = {}) => {
      const { container } = render(
        <KraftForm
          schema={{ ...form([
            { id: 't', name: 't', type: 'time', defaultValue: '21:30', props: { label: 'Time', ...extra } },
            { id: 'd', name: 'd', type: 'datetime', defaultValue: '2026-12-01T21:30', props: { label: 'When', ...(extra.use24Hour === true ? { timeFormat: '24h' } : {}) } },
          ]), settings: { locale } }}
        />
      );
      const text = container.textContent ?? '';
      cleanup();
      return text;
    };
    const us = shown('en-US');
    expect(us).toMatch(/9:30\s?PM/);
    expect(us).not.toMatch(/21:30/);
    const gb = shown('en-GB');
    expect(gb.match(/21:30/g)?.length).toBe(2);
    const chosen = shown('en-US', { use24Hour: true });
    expect(chosen.match(/21:30/g)?.length).toBe(2);
  });
});
