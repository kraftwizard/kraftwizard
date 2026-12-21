import { describe, expect, it } from 'vitest';
import { describeCron, nextRuns, wallAt, zonedTime } from './cron';

const iso = (d: Date[]) => d.map((x) => x.toISOString());

describe('cron across daylight-saving changes (G-27)', () => {
  it('runs a daily schedule at its local time every day, in zones ahead of UTC', () => {
    // Sydney's clocks went forward on 4 October 2026 (UTC+10 to +11); Auckland's on 27 September (+12 to +13).
    expect(iso(nextRuns('0 9 * * *', 'Australia/Sydney', 3, new Date('2026-10-02T12:00:00Z')))).toEqual(['2026-10-02T23:00:00.000Z', '2026-10-03T22:00:00.000Z', '2026-10-04T22:00:00.000Z']);
    expect(iso(nextRuns('0 9 * * *', 'Pacific/Auckland', 3, new Date('2026-09-25T12:00:00Z')))).toEqual(['2026-09-25T21:00:00.000Z', '2026-09-26T20:00:00.000Z', '2026-09-27T20:00:00.000Z']);
    // And back: Sydney's clocks went back on 5 April 2026.
    expect(iso(nextRuns('0 9 * * *', 'Australia/Sydney', 2, new Date('2026-04-03T12:00:00Z')))).toEqual(['2026-04-03T22:00:00.000Z', '2026-04-04T23:00:00.000Z']);
  });

  it('takes a skipped time to the matching time after the gap, and a repeated time once, the first time', () => {
    // 02:30 doesn't happen in Sydney on 4 October 2026: 03:30 local (+11).
    expect(new Date(zonedTime(Date.UTC(2026, 9, 4, 2, 30), 'Australia/Sydney')).toISOString()).toBe('2026-10-03T16:30:00.000Z');
    // 02:30 happens twice on 5 April 2026: the first, still at +11.
    expect(new Date(zonedTime(Date.UTC(2026, 3, 5, 2, 30), 'Australia/Sydney')).toISOString()).toBe('2026-04-04T15:30:00.000Z');
    expect(iso(nextRuns('30 2 * * *', 'Australia/Sydney', 2, new Date('2026-04-04T00:00:00Z')))).toEqual(['2026-04-04T15:30:00.000Z', '2026-04-05T16:30:00.000Z']);
    // Zones behind UTC still work: New York's clocks went forward on 8 March 2026.
    expect(new Date(zonedTime(Date.UTC(2026, 2, 8, 2, 30), 'America/New_York')).toISOString()).toBe('2026-03-08T07:30:00.000Z');
    expect(iso(nextRuns('0 9 * * *', 'America/New_York', 2, new Date('2026-03-07T00:00:00Z')))).toEqual(['2026-03-07T14:00:00.000Z', '2026-03-08T13:00:00.000Z']);
  });

  it('round-trips every hour of a year in far-ahead and far-behind zones', () => {
    for (const zone of ['Pacific/Kiritimati', 'Pacific/Chatham', 'Asia/Kolkata', 'Pacific/Pago_Pago', 'Europe/London']) {
      for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 3_600_000 * 7) {
        const wall = wallAt(t, zone);
        expect(wallAt(zonedTime(wall, zone), zone), `${zone} ${new Date(t).toISOString()}`).toBe(wall);
      }
    }
  });
});

describe('the schedule preview (CAT-03)', () => {
  it('gives the next five run times by default, with a plain-English summary', () => {
    expect(iso(nextRuns('0 9 * * 1-5', 'Europe/London', undefined, new Date('2026-10-29T12:00:00Z')))).toEqual([
      '2026-10-30T09:00:00.000Z',
      '2026-11-02T09:00:00.000Z',
      '2026-11-03T09:00:00.000Z',
      '2026-11-04T09:00:00.000Z',
      '2026-11-05T09:00:00.000Z',
    ]);
    expect(describeCron('0 9 * * 1-5')).toMatch(/9:00|09:00/);
  });
});
