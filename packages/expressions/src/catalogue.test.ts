import { describe, it, expect } from 'vitest';
import {
  addedFunctionNames,
  builtInFunctionNames,
  builtInFunctions,
  builtInPipes,
  collectDependencies,
  evaluateExpression,
  evaluatePipeline,
  ExpressionError,
  expressionIssues,
  functionNames,
  workflowFunctions,
} from './index';
import { MAX_STRING_LENGTH } from './interpreter';

/**
 * MAP-03 and MAP-04: a pipe is sugar for the function of the same name, the
 * catalogue is one allowlist, and a pipeline is one evaluation — one budget.
 */

const fn = builtInFunctions as unknown as Record<string, (...args: unknown[]) => unknown>;
const scope = (extra: Record<string, unknown> = {}) => ({ ...builtInFunctions, ...extra });
const run = (source: string, extra: Record<string, unknown> = {}) => evaluatePipeline(source, { scope: scope(extra) });

/** Busy for `ms`, as a slow function an author's scope might hold. */
const slow = (ms: number) => () => {
  const until = performance.now() + ms;
  while (performance.now() < until) {
    /* spin */
  }
  return 1;
};

describe('pipes are sugar for functions (MAP-03)', () => {
  it('share the function’s implementation wherever their behaviour already matched', () => {
    for (const name of ['lower', 'upper', 'trim', 'first', 'domain', 'default', 'round', 'json']) {
      expect(builtInPipes[name], name).toBe(fn[name]);
      expect(run(`v | ${name}`, { v: ' Ada Lovelace ' })).toEqual(fn[name](' Ada Lovelace '));
    }
  });

  it('keep the output four pipes shipped with, where it differs from the function', () => {
    expect(run('v | count', { v: 'one' })).toBe(1);
    expect(fn.count('one')).toBe(0);
    expect(run('v | join', { v: ['a', 'b'] })).toBe('a, b');
    expect(fn.join(['a', 'b'])).toBe('a,b');
    expect(run('5 | currency:"EUR", "en-GB"')).toBe(fn.formatCurrency(5, 'EUR', 'en-GB'));
    expect(run('5 | currency')).toBe(fn.formatCurrency(5, 'EUR'));
    expect(run('"3" | number')).toBe(3);
  });

  it('take any allowlisted function as a pipe: x | f:a is f(x, a)', () => {
    expect(run('"abcdef" | substring:0, 3')).toBe('abc');
    expect(run('person | get:"address.city", "—"', { person: { address: { city: 'Lyon' } } })).toBe('Lyon');
    expect(expressionIssues('form.name | substring:0, 1')).toEqual([]);
    expect(expressionIssues('form.name | shout')[0]?.code).toBe('template.pipe');
  });

  it('never reach the prototype chain through a pipe or a path', () => {
    expect(() => run('v | __proto__', { v: 1 })).toThrow(/not allowed/);
    expect(() => run('v | get:"__proto__.polluted"', { v: {} })).toThrow(/not allowed/);
    expect(() => run('v | get:"constructor"', { v: {} })).toThrow(/not allowed/);
    // Inherited members are not data: the fallback, not Object.prototype.toString.
    expect(run('v | get:"toString", "none"', { v: {} })).toBe('none');
  });
});

describe('one budget per pipeline (SEC-06)', () => {
  const list = (n: number) => `[${Array.from({ length: n }, () => '1').join(',')}]`;

  it('counts the steps of the value and every pipe’s arguments together', () => {
    // Each part is under 10,000 steps; together they are over it. The time
    // limit is lifted so a busy machine trips the step limit, not the clock.
    const steps = (source: string) => evaluatePipeline(source, { scope: scope(), maxTimeMs: 60_000 });
    const source = `len(${list(4000)}) | default:len(${list(4000)}) | round:len(${list(4000)})`;
    expect(() => steps(source)).toThrow(/exceeded 10000 evaluation steps/);
    expect(() => steps(`len(${list(4000)}) | default:1`)).not.toThrow();
  });

  it('times the whole chain, not each part', () => {
    // Each part takes 40 ms, under the 100 ms limit; the chain takes 120.
    expect(() => run('slow() | default:slow() | default:slow()', { slow: slow(40) })).toThrow(/took longer than 100 ms/);
  });

  it('checks the size of every value along the chain', () => {
    const v = 'a'.repeat(400_000);
    expect(() => run('v | concat:v | concat:v', { v })).toThrow(ExpressionError);
    expect((run('v | concat:v', { v }) as string).length).toBe(800_000);
    expect(() => run('v | json', { v: ['x'.repeat(MAX_STRING_LENGTH)] })).toThrow(ExpressionError);
  });
});

describe('the function catalogue (MAP-04)', () => {
  it('has the workflow additions in the same allowlist', () => {
    expect(fn.domain('jo@Northwind.io')).toBe('northwind.io');
    expect(workflowFunctions.domain).toBe(builtInFunctions.domain);
    expect(fn.first(['x', 'y'])).toBe('x');
    expect(fn.default('', '—')).toBe('—');
    expect(fn.default(0, '—')).toBe(0);
    expect(fn.json({ a: [1] })).toBe('{"a":[1]}');
    expect(fn.get({ a: { b: [10, 20] } }, 'a.b.1')).toBe(20);
    expect(fn.get({ a: { b: [10, 20] } }, ['a', 'b', '0'])).toBe(10);
    expect(fn.get({ a: null }, 'a.b', 'none')).toBe('none');
    expect(fn.get('text', 'length', 'none')).toBe('none');
  });

  it('does date maths in a time zone, across a clock change', () => {
    // 09:00 in New York on the Saturday before clocks go forward…
    const before = '2026-03-07T14:00:00Z';
    expect(fn.timeIn(before, 'America/New_York')).toBe('09:00');
    // …is 09:00 the next day too, an hour less later in UTC.
    expect(fn.addDays(before, 1, 'America/New_York')).toBe('2026-03-08T13:00:00.000Z');
    expect(fn.addDays(before, 1)).toBe('2026-03-08T14:00:00.000Z');
    expect(fn.addHours(before, 24)).toBe('2026-03-08T14:00:00.000Z');
    // A date stays a date.
    expect(fn.addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(fn.addDays('2026-01-31', -31)).toBe('2025-12-31');
    // Late on the 30th in UTC is already the 31st in Tokyo.
    expect(fn.dateIn('2026-10-30T20:00:00Z', 'Asia/Tokyo')).toBe('2026-10-31');
    expect(fn.dateIn('2026-10-30', 'Asia/Tokyo')).toBe('2026-10-30');
    expect(fn.daysBetween('2026-10-30T20:00:00Z', '2026-10-31T01:00:00Z', 'Asia/Tokyo')).toBe(0);
    expect(fn.daysBetween('2026-10-30T20:00:00Z', '2026-10-31T01:00:00Z', 'UTC')).toBe(1);
    expect(fn.weekday('2026-10-30')).toBe(5);
    expect(fn.weekday('2026-10-31T23:30:00Z', 'Asia/Tokyo')).toBe(7);
  });

  it('says so for an unknown time zone, and is empty for what isn’t a date', () => {
    expect(() => fn.dateIn('2026-10-30T20:00:00Z', 'Mars/Olympus')).toThrow(/Unknown time zone/);
    expect(fn.addDays('soon', 1)).toBe('');
    expect(fn.timeIn('2026-10-30')).toBe('');
    expect(fn.weekday('')).toBeNaN();
  });

  it('keeps the names reserved for step IDs as they were, and lists the rest as added', () => {
    // A workflow step can't take one of these as its ID. Adding to this list
    // would make valid definitions invalid; new functions go in
    // addedFunctionNames instead.
    expect([...builtInFunctionNames].sort()).toEqual(
      [
        'abs', 'ceil', 'floor', 'round', 'min', 'max', 'sqrt', 'pow', 'sum', 'avg', 'count', 'concat', 'upper', 'lower',
        'trim', 'len', 'substring', 'replace', 'split', 'join', 'contains', 'startsWith', 'endsWith', 'ifElse', 'isEmpty',
        'coalesce', 'toNumber', 'toString', 'toBoolean', 'formatNumber', 'formatCurrency', 'now', 'today', 'year', 'daysBetween',
      ].sort()
    );
    expect([...addedFunctionNames].sort()).toEqual(
      ['addDays', 'addHours', 'dateIn', 'default', 'domain', 'exp', 'first', 'fixed', 'get', 'json', 'log', 'log10', 'median', 'stdev', 'sumOf', 'timeIn', 'weekday'].sort()
    );
    expect([...functionNames].sort()).toEqual(Object.keys(builtInFunctions).sort());
  });
});

describe('pipes in form logic, by opt-in', () => {
  const values = { a: 4, b: 1, email: 'jo@northwind.io', company: '', lower: 'a field' };

  it('leaves | as bitwise OR by default', () => {
    expect(evaluateExpression('a | b', { values })).toBe(5);
    expect(() => evaluateExpression('email | domain', { values })).not.toThrow();
    expect(evaluateExpression('email | domain', { values })).toBe(0);
  });

  it('reads a top-level | as a pipe when asked, with bitwise OR in parentheses', () => {
    expect(evaluateExpression('email | domain', { values, pipes: true })).toBe('northwind.io');
    expect(evaluateExpression('company | default:"—" | upper', { values, pipes: true })).toBe('—');
    expect(evaluateExpression('(a | b) + 1', { values, pipes: true })).toBe(6);
    // A pipe's name is a function, never a field: the field named `lower` is not called.
    expect(evaluateExpression('email | lower', { values, pipes: true })).toBe('jo@northwind.io');
    expect(evaluateExpression('lower', { values, pipes: true })).toBe('a field');
  });

  it('tracks the fields a piped expression reads, and fields named like functions', () => {
    expect(collectDependencies('email | default:backup', { pipes: true }).sort()).toEqual(['backup', 'email']);
    expect(collectDependencies('count + first')).toEqual(['count', 'first']);
  });
});
