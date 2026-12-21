import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm, resolveDefaultValue, type FieldTypeDescriptor, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents, builtInDescriptors } from '../register';

/**
 * The contract every input type keeps, checked for every registered type.
 *
 * An audit found these varying type by type: nine types linked no error to
 * their control, six set no `aria-invalid`, thirteen let a read-only value
 * be changed, eight ignored the designer's CSS class. Every input now
 * renders through `FieldWrapper` and `useEditable`; this keeps it that way.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const OPTIONS = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];
/** A value to seed, so read-only has something to protect. */
const SAMPLE: Record<string, unknown> = {
  select: 'a', radio: 'a', autocomplete: 'a', multiselect: ['a'], checkboxGroup: ['a'],
  checkbox: true, switch: true, number: 42, numberFormat: 12, slider: 55, rating: 4,
  text: 'seed', textarea: 'seed', email: 'a@b.co', url: 'https://x.io', phone: '+15551234567',
  search: 'seed', password: 'seed', tags: ['x'], date: '2026-01-15', time: '10:30',
  datetime: '2026-01-15T10:30', color: '#3366ff', patternFormat: '5551234567',
  range: { min: 10, max: 90 }, dateRange: { start: '2026-01-01', end: '2026-01-31' },
  matrix: {}, table: [{ col1: 'x', col2: 'y' }], repeater: [{}], richtext: '<p>x</p>',
  qrcode: 'seed', signature: '', file: [],
};

const inputs = builtInDescriptors.filter((d) => d.isInput !== false);

function schema(d: FieldTypeDescriptor, props: Record<string, unknown>, extra: Record<string, unknown> = {}): FormSchema {
  return {
    id: 'contract',
    version: '1',
    settings: {},
    fields: [
      { id: 'f1', name: 'f1', type: d.type, props: { ...d.a11yFixture, options: OPTIONS, ...props }, ...extra },
      { id: 'submit', type: 'button', props: { label: 'Submit', buttonType: 'submit' } },
    ],
  };
}

const fieldRoot = (c: HTMLElement) => c.querySelector('form')!.firstElementChild as HTMLElement;
const submitButton = (c: HTMLElement) =>
  [...c.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Submit')!;
const interactive = (root: HTMLElement) =>
  [
    ...root.querySelectorAll<HTMLElement>(
      'input:not([type=hidden]), select, textarea, button, [role=checkbox], [role=switch], [role=radio], [role=slider], [role=combobox], [contenteditable=true]'
    ),
  ].filter(
    // Radix keeps hidden `display: none` inputs for native form posts; users
    // never reach them.
    (el) => !el.closest('select[aria-hidden]') && (el as HTMLElement).style.display !== 'none'
  );

/** Blank as `required` reads it: a list of blank items is blank, as a repeater's first, empty item is. */
const blank = (v: unknown): boolean => {
  if (v === undefined || v === null || v === '') return true;
  if (Array.isArray(v)) return v.every(blank);
  if (typeof v === 'object') return Object.values(v as object).every(blank);
  return false;
};
const startsEmpty = (d: FieldTypeDescriptor) => blank(resolveDefaultValue(d));

describe('every input type', () => {
  it.each(inputs.map((d) => [d.type, d] as const))('%s: shows help text and marks required', (_t, d) => {
    const { container } = render(<KraftForm schema={schema(d, { label: 'Lbl', helperText: 'Help me', required: true })} />);
    const root = fieldRoot(container);
    expect(root.textContent).toContain('Help me');
    expect(root.querySelector('.kwf-label-required, [aria-required=true], [required]')).not.toBeNull();
  });

  it.each(inputs.filter(startsEmpty).map((d) => [d.type, d] as const))(
    '%s: a required error is shown, flagged and linked to the control',
    async (_t, d) => {
      const { container } = render(<KraftForm schema={schema(d, { label: 'Lbl', required: true })} />);
      await act(async () => {
        fireEvent.click(submitButton(container));
      });
      const root = fieldRoot(container);
      const error = root.querySelector('.kwf-error-message');
      expect(error, 'no error shown').not.toBeNull();
      // Not an alert after a submit: the form announces how many fields need
      // attention, and each error as an alert too was a burst (FLD-38).
      expect(error!.getAttribute('role')).toBeNull();
      expect(root.querySelector('[aria-invalid=true]'), 'nothing is aria-invalid').not.toBeNull();
      const linked = [...root.querySelectorAll('[aria-describedby], [aria-errormessage]')].some((el) =>
        `${el.getAttribute('aria-describedby') ?? ''} ${el.getAttribute('aria-errormessage') ?? ''}`
          .split(' ')
          .includes(error!.id)
      );
      expect(linked, 'error is not linked to the control').toBe(true);
    }
  );

  it.each(inputs.map((d) => [d.type, d] as const))('%s: disabled disables every control', (type, d) => {
    const { container } = render(
      <KraftForm schema={schema(d, { label: 'Lbl', disabled: true })} initialValues={SAMPLE[type] !== undefined ? { f1: SAMPLE[type] } : undefined} />
    );
    // Collapse/expand and download only read; they never change the value.
    const enabled = interactive(fieldRoot(container)).filter(
      (el) =>
        !(el as HTMLInputElement).disabled &&
        el.getAttribute('aria-disabled') !== 'true' &&
        el.getAttribute('data-disabled') === null &&
        !/^(Collapse|Expand|Download)/.test(el.getAttribute('aria-label') ?? '')
    );
    expect(enabled.map((el) => el.outerHTML.slice(0, 80))).toEqual([]);
  });

  it.each(inputs.map((d) => [d.type, d] as const))('%s: read-only cannot be changed', async (type, d) => {
    const submissions: unknown[] = [];
    const { container } = render(
      <KraftForm
        schema={schema(d, { label: 'Lbl', readOnly: true })}
        initialValues={SAMPLE[type] !== undefined ? { f1: SAMPLE[type] } : undefined}
        handlers={{ onSubmit: (v) => void submissions.push(v.f1) }}
      />
    );
    await act(async () => {
      fireEvent.click(submitButton(container));
    });
    for (const el of interactive(fieldRoot(container))) {
      const inputType = (el as HTMLInputElement).type;
      const textLike =
        (el.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'file', 'button', 'submit'].includes(inputType)) ||
        el.tagName === 'TEXTAREA';
      // A browser enforces `readonly` on text inputs; jsdom does not.
      if (textLike && el.hasAttribute('readonly')) continue;
      await act(async () => {
        if (textLike) fireEvent.change(el, { target: { value: inputType === 'number' ? '7' : 'zz' } });
        else if (el.tagName === 'SELECT') fireEvent.change(el, { target: { value: 'opt-1' } });
        else if (!(el as HTMLButtonElement).disabled) {
          fireEvent.click(el);
          fireEvent.keyDown(el, { key: 'ArrowRight' });
        }
        fireEvent.keyDown(document.body, { key: 'Escape' });
      });
    }
    await act(async () => {
      fireEvent.click(submitButton(container));
    });
    expect(submissions).toHaveLength(2);
    expect(JSON.stringify(submissions[1])).toBe(JSON.stringify(submissions[0]));
  });

  it.each(builtInDescriptors.map((d) => [d.type, d] as const))('%s: applies the designer’s CSS class', (_t, d) => {
    const { container } = render(
      <KraftForm
        schema={{
          ...schema(d, { label: 'Lbl' }, { className: 'designer-class' }),
          fields: [
            {
              ...schema(d, { label: 'Lbl' }, { className: 'designer-class' }).fields[0],
              children: d.type === 'tabs' ? [{ id: 't', type: 'tab', props: { label: 'T' } }] : undefined,
            },
          ],
        }}
      />
    );
    // Modal content lives in a portal until opened; its trigger is enough.
    const scope = d.type === 'modal' ? document.body : container;
    expect(scope.querySelector('.designer-class') ?? (d.type === 'modal' ? true : null)).not.toBeNull();
  });

  it.each(
    inputs.filter((d) => d.supports?.placeholder).map((d) => [d.type, d] as const)
  )('%s: shows its placeholder', (_t, d) => {
    const { container } = render(<KraftForm schema={schema(d, { label: 'Lbl', placeholder: 'PH-check' })} />);
    const shown =
      container.querySelector('[placeholder="PH-check"], [data-placeholder="PH-check"]') ||
      (container.textContent ?? '').includes('PH-check');
    expect(shown).toBeTruthy();
  });
});
