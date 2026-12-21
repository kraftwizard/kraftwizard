import { describe, it, expect, afterEach, vi } from 'vitest';
import { validateValues } from '../server/validate';
import type { FormSchema } from '../types/schema';

/**
 * `'today'` is the respondent's today, not the server's (F-05). At 20:00 UTC
 * on 14 January it is already 15 January in Auckland: a server in UTC told a
 * New Zealander their own today was in the future.
 */

afterEach(() => vi.useRealTimers());

const at = (iso: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso));
};

describe('today in the respondent’s time zone (F-05)', () => {
  const limit: FormSchema = {
    id: 'd',
    version: '1',
    fields: [{ id: 'when', name: 'when', type: 'date', validation: [{ type: 'maxDate', value: 'today' }, { type: 'minDate', value: 'today' }] }],
  };

  it('reads date limits in the zone given', async () => {
    at('2026-01-14T20:00:00Z');
    expect((await validateValues(limit, { when: '2026-01-15' }, { timeZone: 'Pacific/Auckland' })).valid).toBe(true);
    expect((await validateValues(limit, { when: '2026-01-15' }, { timeZone: 'UTC' })).valid).toBe(false);
    expect((await validateValues(limit, { when: '2026-01-14' }, { timeZone: 'UTC' })).valid).toBe(true);
  });

  it('reads conditions in the zone given', async () => {
    at('2026-01-14T20:00:00Z');
    const schema: FormSchema = {
      id: 'c',
      version: '1',
      fields: [
        { id: 'start', name: 'start', type: 'date' },
        {
          id: 'reason',
          name: 'reason',
          type: 'text',
          props: { required: true },
          // Asked only for a start date after today.
          conditions: [{ when: { field: 'start', operator: 'greaterThan', value: 'today' }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
      ],
    };
    // 15 January: tomorrow in UTC, today in Auckland.
    expect((await validateValues(schema, { start: '2026-01-15' }, { timeZone: 'UTC' })).errors).toHaveProperty('reason');
    expect((await validateValues(schema, { start: '2026-01-15' }, { timeZone: 'Pacific/Auckland' })).valid).toBe(true);
  });

  it('refuses a zone that is no zone, rather than guessing', async () => {
    const result = await validateValues(limit, { when: '2026-01-14' }, { timeZone: 'Mars/Olympus' });
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveProperty('_form');
  });
});
