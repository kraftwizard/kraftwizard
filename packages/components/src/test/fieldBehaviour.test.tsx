import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { KraftForm, type FormSchema, type FieldTypeDescriptor } from '@kraftwizard/forms-core';
import { registerAllComponents, builtInDescriptors } from '../register';

/**
 * Does each field type actually *work*?
 *
 * `registry.test.tsx` proves every type renders a labelled, accessible
 * control. That is a lower bar than it sounds: a field can render perfectly
 * and still never call `onChange`, drop its value on mount, or store it under
 * the wrong key. None of those show up in a render or an axe assertion.
 *
 * These suites drive the value path end to end, table-driven over the registry
 * so a newly registered type is covered the moment it is added:
 *
 *  1. a seeded value survives to submission     (store wiring, key resolution)
 *  2. a seeded value is visible in the control  (the component reads `value`)
 *  3. editing the control changes what is submitted (the component calls `onChange`)
 *  4. required validation blocks an empty submit
 */

beforeAll(() => registerAllComponents());

// Must be a hook, not a call at the end of each body: a failing assertion
// throws before an inline cleanup() runs, and the leftover DOM then breaks
// every later case with "found multiple elements".
afterEach(cleanup);

const inputDescriptors = builtInDescriptors.filter((d) => d.isInput !== false);

/**
 * A representative non-empty value per type.
 *
 * Types whose value must match their own options are listed explicitly; the
 * rest are derived from the descriptor's `defaultValue`, so a new type gets a
 * plausible value without being added here.
 */
const SAMPLE: Record<string, unknown> = {
  select: 'a',
  radio: 'a',
  radioGroup: 'a',
  autocomplete: 'a',
  multiselect: ['a'],
  checkboxGroup: ['a'],
  checkbox: true,
  switch: true,
  toggle: true,
  number: 42,
  numberFormat: 1234.5,
  slider: 55,
  rating: 4,
  progress: 60,
  progressCircle: 60,
  range: { min: 10, max: 90 },
  dateRange: { start: '2026-01-01', end: '2026-01-31' },
  date: '2026-01-15',
  datePicker: '2026-01-15',
  calendar: '2026-01-15',
  datetime: '2026-01-15T10:30',
  time: '10:30',
  timePicker: '10:30',
  color: '#3366ff',
  colorPicker: '#3366ff',
  tags: ['alpha', 'beta'],
  tagPicker: ['alpha', 'beta'],
  file: [],
  matrix: { 'Row 1': 'Col 1' },
  table: [{ a: 'cell' }],
  repeater: [{ a: 'one' }],
  patternFormat: '5551234567',
  phone: '+15551234567',
  email: 'someone@example.com',
  url: 'https://example.com',
  richtext: '<p>Some rich text</p>',
  signature: 'data:image/png;base64,AAAA',
  qrcode: 'https://example.com',
};

/** Fall back to a distinct value of whatever shape the type declares. */
function sampleFor(descriptor: FieldTypeDescriptor): unknown {
  if (descriptor.type in SAMPLE) return SAMPLE[descriptor.type];

  const empty =
    typeof descriptor.defaultValue === 'function'
      ? (descriptor.defaultValue as () => unknown)()
      : descriptor.defaultValue;

  if (typeof empty === 'number') return 7;
  if (typeof empty === 'boolean') return true;
  if (Array.isArray(empty)) return ['sample'];
  if (empty && typeof empty === 'object') return empty;
  return 'sample value';
}

function schemaFor(descriptor: FieldTypeDescriptor, extraProps: Record<string, unknown> = {}) {
  const schema: FormSchema = {
    id: 'test-form',
    version: '1.0.0',
    fields: [
      {
        id: `${descriptor.type}-1`,
        name: descriptor.type,
        type: descriptor.type,
        props: { ...descriptor.a11yFixture, label: 'Field label', ...extraProps },
      },
      { id: 'submit', type: 'button', props: { label: 'Submit', buttonType: 'submit' } },
    ],
    settings: {},
  };
  return schema;
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

describe('a seeded value reaches submission', () => {
  it.each(inputDescriptors.map((d) => [d.type, d] as const))(
    '%s round-trips its value',
    async (type, descriptor) => {
      const onSubmit = vi.fn();
      const value = sampleFor(descriptor);

      render(
        <KraftForm
          schema={schemaFor(descriptor)}
          initialValues={{ [type]: value }}
          handlers={{ onSubmit }}
        />
      );

      submit();

      await waitFor(() =>
        expect(onSubmit, `${type} never submitted`).toHaveBeenCalled()
      );
      // A component that ignores `value` and manages its own state would
      // submit the registry default here instead of what was seeded.
      expect(onSubmit.mock.calls[0][0], `${type} lost or altered its value`).toMatchObject({
        [type]: value,
      });

    }
  );
});

/**
 * Types whose value is not readable from the DOM as text or an input value.
 *
 * A signature is pixels on a canvas, a QR code is an SVG path, a file input
 * cannot be given a value programmatically, and progress renders a bar rather
 * than an editable control. Their round-trip is covered above; there is simply
 * nothing to read back visually.
 */
const VALUE_NOT_IN_DOM = new Set([
  // Displayed deliberately reformatted: a currency field shows "$1,234.50",
  // a pattern field "(555) 123-4567", a date picker a localised label. That
  // the underlying value survives is what the round-trip suite asserts.
  'numberFormat',
  'patternFormat',
  'phone',
  'date',
  'datePicker',
  'calendar',
  'datetime',
  'signature',
  'qrcode',
  'file',
  'uploader',
  'progress',
  'progressLine',
  'progressCircle',
  'matrix',
  'table',
  'repeater',
  'dateRange',
  'range',
  'richtext',
]);

describe('a seeded value is visible in the control', () => {
  const visible = inputDescriptors.filter((d) => !VALUE_NOT_IN_DOM.has(d.type));

  it.each(visible.map((d) => [d.type, d] as const))(
    '%s reflects its value',
    (type, descriptor) => {
      const value = sampleFor(descriptor);
      const { container } = render(
        <KraftForm schema={schemaFor(descriptor)} initialValues={{ [type]: value }} />
      );

      if (typeof value === 'boolean') {
        // Checkboxes and switches expose state, not a value string.
        const toggle = container.querySelector(
          'input[type="checkbox"], [role="checkbox"], [role="switch"]'
        );
        expect(toggle, `${type} rendered no toggle`).not.toBeNull();
        const checked =
          (toggle as HTMLInputElement).checked ??
          toggle!.getAttribute('aria-checked') === 'true';
        expect(
          checked || toggle!.getAttribute('data-state') === 'checked',
          `${type} did not show its checked state`
        ).toBe(true);
        return;
      }

      const expected = Array.isArray(value) ? String(value[0]) : String(value);
      const controls = [
        ...container.querySelectorAll<HTMLInputElement>('input, textarea, select'),
      ];
      const inValue = controls.some((c) => String(c.value).includes(expected));
      // Composite widgets (a combobox, a rating) render the value as text
      // rather than putting it in an input.
      const inText = (container.textContent ?? '').includes(expected);
      const inAria = !!container.querySelector(
        `[aria-valuenow="${expected}"], [aria-valuetext*="${expected}"]`
      );

      expect(
        inValue || inText || inAria,
        `${type} rendered nothing containing "${expected}"`
      ).toBe(true);

    }
  );
});

/**
 * Types driven by a plain native control, so a generic edit is meaningful.
 *
 * Everything else needs widget-specific choreography (opening a Radix
 * popover, drawing on a canvas, dragging a slider handle) — those are covered
 * by the round-trip suite and, for the ones that matter most, by the
 * examples e2e.
 */
const TEXTUAL = [
  'text',
  'textarea',
  'email',
  'password',
  'search',
  'url',
  'phone',
  'patternFormat',
] as const;

describe('editing the control changes what is submitted', () => {
  it.each(TEXTUAL)('%s submits what was typed', async (type) => {
    const descriptor = builtInDescriptors.find((d) => d.type === type)!;
    const onSubmit = vi.fn();

    const { container } = render(
      <KraftForm schema={schemaFor(descriptor)} handlers={{ onSubmit }} />
    );

    // A phone or pattern field strips non-digits, so a word would legitimately
    // format down to nothing.
    // Email and URL check their own format now, so type valid ones.
    const typed = ['phone', 'patternFormat'].includes(type)
      ? '5551234567'
      : type === 'email'
        ? 'typed@example.com'
        : type === 'url'
          ? 'https://typed.example'
          : 'typed-value';
    const control = container.querySelector<HTMLInputElement>('input, textarea')!;
    fireEvent.change(control, { target: { value: typed } });
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const submitted = String(onSubmit.mock.calls[0][0][type] ?? '');
    // A phone is stored in E.164, with its calling code (+1 by default).
    const expected = type === 'phone' ? `1${typed}` : typed;
    // Formatted inputs legitimately reshape what was typed, so compare on
    // content rather than an exact string.
    const normalise = (v: string) => v.replace(/[^a-z0-9]/gi, '');
    expect(normalise(submitted), `${type} did not submit the edit`).toBe(normalise(expected));

  });

  it('checkbox submits its toggled state', async () => {
    const descriptor = builtInDescriptors.find((d) => d.type === 'checkbox')!;
    const onSubmit = vi.fn();
    const { container } = render(
      <KraftForm schema={schemaFor(descriptor)} handlers={{ onSubmit }} />
    );

    fireEvent.click(container.querySelector('input[type="checkbox"], [role="checkbox"]')!);
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].checkbox).toBe(true);
  });

  it('radio submits the option that was picked', async () => {
    const descriptor = builtInDescriptors.find((d) => d.type === 'radio')!;
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaFor(descriptor, {
          options: [
            { value: 'a', label: 'Option A' },
            { value: 'b', label: 'Option B' },
          ],
        })}
        handlers={{ onSubmit }}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Option B' }));
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].radio).toBe('b');
  });

  it('select submits the option that was chosen', async () => {
    const descriptor = builtInDescriptors.find((d) => d.type === 'select')!;
    const onSubmit = vi.fn();
    const { container } = render(
      <KraftForm
        schema={schemaFor(descriptor, {
          options: [
            { value: 'a', label: 'Option A' },
            { value: 'b', label: 'Option B' },
          ],
        })}
        handlers={{ onSubmit }}
      />
    );

    // Radix renders a hidden native select alongside its button trigger. Its
    // option values are positional keys (Radix only takes strings); the
    // store receives the option's own value.
    const native = container.querySelector('select');
    expect(native, 'select rendered no native control').not.toBeNull();
    fireEvent.change(native!, { target: { value: 'opt-1' } });
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].select).toBe('b');
  });
});

describe('required validation blocks an empty submit', () => {
  // If a type never registers a value, `required` silently passes and a blank
  // field sails through — the failure mode is a form that submits nothing.
  // A type whose registry default is already a real value (a slider at 0, a
  // colour at #000000, a range at its bounds) is not empty when untouched, so
  // `required` rightly passes. Only types that start genuinely blank belong
  // in this suite.
  const startsEmpty = (d: FieldTypeDescriptor) => {
    const empty =
      typeof d.defaultValue === 'function'
        ? (d.defaultValue as () => unknown)()
        : d.defaultValue;
    if (empty === undefined || empty === null || empty === '') return true;
    return Array.isArray(empty) ? empty.length === 0 : false;
  };
  const validatable = inputDescriptors.filter(startsEmpty);

  it.each(validatable.map((d) => [d.type, d] as const))(
    '%s reports a required error when empty',
    async (type, descriptor) => {
      const onSubmit = vi.fn();
      const schema = schemaFor(descriptor);
      schema.fields[0].validation = [{ type: 'required', message: 'This is required' }];

      render(<KraftForm schema={schema} handlers={{ onSubmit }} />);
      submit();

      await waitFor(() =>
        expect(
          screen.queryAllByText('This is required').length,
          `${type} accepted an empty required value`
        ).toBeGreaterThan(0)
      );
      expect(onSubmit, `${type} submitted despite a required error`).not.toHaveBeenCalled();

    }
  );
});
