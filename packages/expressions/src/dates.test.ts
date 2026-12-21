import { describe, it, expect, vi, afterEach } from 'vitest';
import { evaluateExpression } from './index';

/**
 * Date functions read dates as the form stores them, in local time
 * (CORE-27). `YYYY-MM-DD` went through `new Date()`, which reads it as UTC
 * midnight: in New York `year('2024-01-01')` was 2023. `npm run test:tz`
 * runs this file in Kolkata and New York as well as here.
 */

const run = (expression: string, values: Record<string, unknown> = {}) => evaluateExpression(expression, { values });

afterEach(() => vi.useRealTimers());

describe('dates in expressions', () => {
  it('year() is the calendar year of a date', () => {
    expect(run('year(d)', { d: '2024-01-01' })).toBe(2024);
    expect(run('year(d)', { d: '2023-12-31' })).toBe(2023);
    expect(run('year(d)', { d: '2024-01-01T00:30' })).toBe(2024);
  });

  it('daysBetween() counts calendar days', () => {
    expect(run('daysBetween(a, b)', { a: '2024-01-01', b: '2024-01-31' })).toBe(30);
    // Across the March clock change in the US and Europe.
    expect(run('daysBetween(a, b)', { a: '2024-03-09', b: '2024-03-12' })).toBe(3);
    // A date and a date-time on its next day, both local.
    expect(run('daysBetween(a, b)', { a: '2024-01-01', b: '2024-01-02T00:00' })).toBe(1);
    expect(run('daysBetween(a, b)', { a: 'soon', b: '2024-01-02' })).toBe(0);
  });

  it('today() is the local date', () => {
    // 00:30 on 17 Oct where the test runs; in UTC it may still be 16 Oct.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 17, 0, 30));
    expect(run('today()')).toBe('2026-10-17');
    vi.setSystemTime(new Date(2026, 9, 17, 23, 30));
    expect(run('today()')).toBe('2026-10-17');
  });
});

describe('a date-time without a zone (F-12)', () => {
  // As a date-time field holds it: a clock's reading. `npm run test:tz` runs
  // these in Kolkata and New York too, and every answer is the same.
  it('is read as the clock shows it, whatever zone the machine is in', () => {
    expect(run('dateIn(v, "Asia/Tokyo")', { v: '2026-03-01T23:30' })).toBe('2026-03-01');
    expect(run('dateIn(v)', { v: '2026-03-01T00:15' })).toBe('2026-03-01');
    expect(run('timeIn(v, "America/New_York")', { v: '2026-03-01T09:30' })).toBe('09:30');
    expect(run('weekday(v)', { v: '2026-03-01T23:30' })).toBe(7);
  });

  it('moves by days and hours on the clock, and keeps its own shape', () => {
    // Across the US clock change on 8 March: the clock still reads 09:30.
    expect(run('addDays(v, 1)', { v: '2026-03-07T09:30' })).toBe('2026-03-08T09:30');
    expect(run('addDays(v, -1, "America/New_York")', { v: '2026-03-01T09:30:15' })).toBe('2026-02-28T09:30:15');
    expect(run('addHours(v, 20)', { v: '2026-03-07 09:30' })).toBe('2026-03-08 05:30');
    expect(run('addHours(v, 0.5)', { v: '2026-03-07T09:30:00.250' })).toBe('2026-03-07T10:00:00.250');
  });

  it('counts days between two such readings, and from a date', () => {
    // Elapsed on the clock, rounded, as between dates: 26 hours is a day.
    expect(run('daysBetween(a, b)', { a: '2026-03-07T23:00', b: '2026-03-09T01:00' })).toBe(1);
    expect(run('daysBetween(a, b)', { a: '2026-03-08T00:00', b: '2026-03-09T00:00' })).toBe(1);
    expect(run('daysBetween(a, b)', { a: '2026-03-07', b: '2026-03-09T00:00' })).toBe(2);
    expect(run('daysBetween(a, b, "Asia/Tokyo")', { a: '2026-03-07T23:00', b: '2026-03-08T01:00' })).toBe(1);
  });

  it('reads a date alone as its day, and an instant’s year in UTC', () => {
    expect(run('timeIn(v)', { v: '2026-03-01' })).toBe('');
    expect(run('addDays(v, 1)', { v: '2026-02-28' })).toBe('2026-03-01');
    expect(run('addHours(v, 1)', { v: '2026-03-01' })).toBe('2026-03-01T01:00:00.000Z');
    // In Tokyo it is already 2027 locally; every machine now says 2026.
    expect(run('year(v)', { v: '2026-12-31T20:00:00Z' })).toBe(2026);
  });

  it('leaves a date-time with a zone as the instant it is', () => {
    expect(run('timeIn(v, "Asia/Tokyo")', { v: '2026-03-01T09:30:00Z' })).toBe('18:30');
    expect(run('addDays(v, 1)', { v: '2026-03-01T09:30:00Z' })).toBe('2026-03-02T09:30:00.000Z');
  });
});
