import { describe, it, expect } from 'vitest';
import { isEmailAddress, MAX_EMAIL_LENGTH } from './email';
import { validateValues } from '../server/validate';
import type { FormSchema } from '../types/schema';

/** The pattern the check replaced, for values short enough to be safe with it. */
const PREVIOUS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

describe('the email check (F-02)', () => {
  it('accepts and refuses what the pattern it replaced did', () => {
    const cases = [
      'ada@example.com', 'a@b.c', 'first.last@sub.example.co.uk', 'x+tag@example.io',
      '', '@example.com', 'ada@', 'ada@example', 'ada@.com', 'ada@example.', 'ada@@example.com',
      'ada@ex@ample.com', 'a da@example.com', 'ada@exa mple.com', 'ada@ex.ample.', 'ada@.example.com',
      'ada@e.x', 'ada@..', 'ada@a..b', '.@a.b', 'ada@a.b\n', '\tada@a.b', 'ada@a.b.', 'a@.b.c',
    ];
    for (const value of cases) expect(isEmailAddress(value), value).toBe(PREVIOUS.test(value));
  });

  it('refuses an address longer than SMTP carries', () => {
    const local = 'a'.repeat(MAX_EMAIL_LENGTH - '@example.com'.length);
    expect(isEmailAddress(`${local}@example.com`)).toBe(true);
    expect(isEmailAddress(`${local}a@example.com`)).toBe(false);
  });

  it('answers a submission built to backtrack at once, not in seconds', async () => {
    // `a@`, 40,000 dots and `@` took 24 s through the pattern; it grows quadratically.
    const schema: FormSchema = { id: 'e', version: '1', fields: [{ id: 'f', name: 'email', type: 'text', validation: [{ type: 'email' }] }] };
    const hostile = `a@${'.'.repeat(100_000)}@`;
    const started = performance.now();
    const result = await validateValues(schema, { email: hostile });
    expect(performance.now() - started).toBeLessThan(2_000);
    expect(result.valid).toBe(false);
  });
});
