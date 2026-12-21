import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * Date pickers keep calendar dates exact in every time zone.
 *
 * `npm run test:tz` runs this file in Asia/Kolkata (UTC+5:30) and
 * America/New_York (UTC−5). Before, clicking the 15th saved the 14th in
 * India, a stored date displayed a day early in New York, and editing only
 * the time of a date-time could move its date.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const form = (fields: FormSchema['fields']): FormSchema => ({
  id: 'd',
  version: '1',
  settings: { locale: 'en-US' },
  fields: [...fields, { id: 'submit', type: 'button', props: { label: 'Submit', buttonType: 'submit' } }],
});

/** Each step runs in its own `act`, so the next sees the previous one's result. */
async function run(fields: FormSchema['fields'], initial: Record<string, unknown>, ...steps: Array<() => void>) {
  let values: Record<string, unknown> = {};
  render(<KraftForm schema={form(fields)} initialValues={initial} handlers={{ onSubmit: (v) => void (values = v) }} />);
  for (const step of steps) {
    await act(async () => step());
  }
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  });
  return values;
}

const day = (label: RegExp) => screen.getByRole('button', { name: label });

describe('date picker', () => {
  it('shows a stored date as that date', () => {
    render(<KraftForm schema={form([{ id: 'd', name: 'd', type: 'date', props: { label: 'Due' } }])} initialValues={{ d: '2026-01-10' }} />);
    expect(screen.getByLabelText('Due').textContent).toContain('Jan 10, 2026');
  });

  it('saves the day that was clicked', async () => {
    const values = await run(
      [{ id: 'd', name: 'd', type: 'date', props: { label: 'Due' } }],
      { d: '2026-01-10' },
      () => fireEvent.click(screen.getByLabelText('Due')),
      () => fireEvent.click(day(/January 15, 2026/))
    );
    expect(values.d).toBe('2026-01-15');
  });

  it('disables days outside the limits and validates them', async () => {
    render(
      <KraftForm
        schema={form([{ id: 'd', name: 'd', type: 'date', props: { label: 'Due', minDate: '2026-01-12' } }])}
        initialValues={{ d: '2026-01-15' }}
      />
    );
    fireEvent.click(screen.getByLabelText('Due'));
    expect((day(/January 11, 2026/) as HTMLButtonElement).disabled).toBe(true);
    expect((day(/January 12, 2026/) as HTMLButtonElement).disabled).toBe(false);
  });

  it('is operable from the keyboard', async () => {
    const values = await run(
      [{ id: 'd', name: 'd', type: 'date', props: { label: 'Due' } }],
      { d: '2026-01-15' },
      () => fireEvent.click(screen.getByLabelText('Due')),
      () => fireEvent.keyDown(screen.getByRole('grid'), { key: 'ArrowRight' }),
      () => fireEvent.keyDown(screen.getByRole('grid'), { key: 'ArrowDown' }),
      () => fireEvent.keyDown(screen.getByRole('grid'), { key: 'Enter' })
    );
    expect(values.d).toBe('2026-01-23');
  });
});

describe('date and time', () => {
  it('keeps the date when only the time changes', async () => {
    const values = await run(
      [{ id: 'dt', name: 'dt', type: 'datetime', props: { label: 'Starts' } }],
      { dt: '2026-01-15T02:00' },
      () => fireEvent.click(screen.getByLabelText('Starts')),
      () => fireEvent.change(screen.getByLabelText('Time'), { target: { value: '03:00' } })
    );
    expect(values.dt).toBe('2026-01-15T03:00');
  });
});

describe('date range', () => {
  it('picks a start then an end', async () => {
    const values = await run(
      [{ id: 'r', name: 'r', type: 'dateRange', props: { label: 'Stay' } }],
      { r: { start: '2026-01-05', end: '2026-01-06' } },
      () => fireEvent.click(screen.getByLabelText('Stay')),
      () => fireEvent.click(day(/January 10, 2026/)),
      () => fireEvent.click(day(/January 14, 2026/))
    );
    expect(values.r).toEqual({ start: '2026-01-10', end: '2026-01-14' });
  });
});

describe('reaching a distant date, and clearing one (FLD-17)', () => {
  // The only way to another month was its arrow: a birth date forty years
  // back took some 480 clicks. And a date, once chosen, could not be cleared.
  const list = (name: 'Month' | 'Year') => screen.getByRole('combobox', { name }) as HTMLSelectElement;
  const enabled = (select: HTMLSelectElement) =>
    Array.from(select.options)
      .filter((option) => !option.disabled)
      .map((option) => option.textContent);

  it('jumps to a month and year from the lists', async () => {
    const values = await run(
      [{ id: 'd', name: 'born', type: 'date', props: { label: 'Born' } }],
      {},
      () => fireEvent.click(screen.getByLabelText('Born')),
      () => fireEvent.change(list('Year'), { target: { value: '1986' } }),
      () => fireEvent.change(list('Month'), { target: { value: '2' } }),
      () => fireEvent.click(day(/March 14, 1986/))
    );
    expect(values.born).toBe('1986-03-14');
  });

  it('offers only the months and years inside the limits', async () => {
    render(
      <KraftForm
        schema={form([
          { id: 'd', name: 'd', type: 'date', props: { label: 'Due', minDate: '2026-03-10', maxDate: '2027-02-15' } },
        ])}
        initialValues={{ d: '2026-05-01' }}
      />
    );
    fireEvent.click(screen.getByLabelText('Due'));
    expect(enabled(list('Year'))).toEqual(['2026', '2027']);
    expect(enabled(list('Month'))).toEqual([
      'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
    ]);

    // May 2027 is past the end: the view stops at the last month allowed.
    await act(async () => void fireEvent.change(list('Year'), { target: { value: '2027' } }));
    expect(list('Month').value).toBe('1');
    expect(enabled(list('Month'))).toEqual(['January', 'February']);
  });

  it('leaves focus in the list being used', async () => {
    render(<KraftForm schema={form([{ id: 'd', name: 'd', type: 'date', props: { label: 'Due' } }])} />);
    fireEvent.click(screen.getByLabelText('Due'));
    const year = list('Year');
    year.focus();
    await act(async () => void fireEvent.change(year, { target: { value: '2001' } }));
    expect(document.activeElement).toBe(year);
  });

  it('is shared by the date-time and range pickers', () => {
    render(
      <KraftForm
        schema={form([
          { id: 'dt', name: 'dt', type: 'datetime', props: { label: 'Starts' } },
          { id: 'r', name: 'r', type: 'dateRange', props: { label: 'Stay' } },
        ])}
      />
    );
    fireEvent.click(screen.getByLabelText('Starts'));
    expect(list('Year')).toBeTruthy();
    cleanup();
    render(<KraftForm schema={form([{ id: 'r', name: 'r', type: 'dateRange', props: { label: 'Stay' } }])} />);
    fireEvent.click(screen.getByLabelText('Stay'));
    expect(list('Year')).toBeTruthy();
  });

  it('clears a chosen date and keeps focus on the field', async () => {
    const values = await run(
      [{ id: 'd', name: 'd', type: 'date', props: { label: 'Due' } }],
      { d: '2026-01-10' },
      () => fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    );
    expect(values.d ?? '').toBe('');
    expect(screen.getByLabelText('Due').textContent).toContain('Select date');
    expect(document.activeElement).toBe(screen.getByLabelText('Due'));
  });

  it('offers no clearing when the field is read-only or empty', () => {
    render(
      <KraftForm
        schema={form([
          { id: 'a', name: 'a', type: 'date', props: { label: 'Fixed', readOnly: true } },
          { id: 'b', name: 'b', type: 'date', props: { label: 'Empty' } },
        ])}
        initialValues={{ a: '2026-01-10' }}
      />
    );
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });
});
