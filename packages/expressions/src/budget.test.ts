import { describe, it, expect } from 'vitest';
import { builtInFunctions, evaluateExpression, renderTemplate, templateValue } from './index';
import { ExpressionError, MAX_ARRAY_LENGTH, MAX_STRING_LENGTH } from './interpreter';

/**
 * Work budgets beyond the step count (SEC-06).
 *
 * The step budget counts syntax nodes, not work: one `replace` that moves
 * megabytes is one step. Three nested `replace` calls on a 100-character value
 * built a ~100-million-character string inside one synchronous render, and
 * nothing bounded how long an evaluation could take. The workflow runtime
 * will run expressions written by users on a server, where that is a
 * denial of service rather than a frozen tab.
 */

const timed = (run: () => unknown) => {
  const start = performance.now();
  let error: unknown;
  try {
    run();
  } catch (caught) {
    error = caught;
  }
  return { ms: performance.now() - start, error };
};

describe('the size of what an expression produces', () => {
  it('stops nested replace calls before they build a huge string', () => {
    const r = 'x'.repeat(100);
    const { ms, error } = timed(() =>
      evaluateExpression(`replace(replace(replace(v, '', r), '', r), '', r)`, { values: { v: 'a'.repeat(100), r } })
    );
    expect(error).toBeInstanceOf(ExpressionError);
    expect((error as Error).message).toMatch(/longer than 1000000 characters/);
    expect(ms).toBeLessThan(500);
  });

  it('stops concat, join and + past the limit', () => {
    const big = 'a'.repeat(MAX_STRING_LENGTH / 2 + 1);
    expect(() => evaluateExpression('concat(v, v)', { values: { v: big } })).toThrow(ExpressionError);
    expect(() => evaluateExpression('join([v, v], "")', { values: { v: big } })).toThrow(ExpressionError);
    expect(() => evaluateExpression('v + v', { values: { v: big } })).toThrow(ExpressionError);
  });

  it('stops split past the array limit', () => {
    expect(() => evaluateExpression("split(v, '')", { values: { v: 'a'.repeat(MAX_ARRAY_LENGTH + 1) } })).toThrow(
      ExpressionError
    );
  });

  it('checks what a function from the scope returns', () => {
    const huge = () => 'a'.repeat(MAX_STRING_LENGTH + 1);
    expect(() => evaluateExpression('huge()', { extras: { huge } })).toThrow(ExpressionError);
  });

  it('leaves ordinary expressions alone', () => {
    const values = { first: 'Ada', last: 'Lovelace', items: [2, 3], v: 'a-b-c' };
    expect(evaluateExpression("first + ' ' + last", { values })).toBe('Ada Lovelace');
    expect(evaluateExpression("replace(v, '-', ' and ')", { values })).toBe('a and b and c');
    expect(evaluateExpression("join(split(v, '-'), '+')", { values })).toBe('a+b+c');
    expect(evaluateExpression('sum(items) ** 2', { values })).toBe(25);
  });
});

describe('exponents', () => {
  it('are limited for ** and pow', () => {
    expect(() => evaluateExpression('2 ** 1001')).toThrow(/Exponents are limited/);
    expect(() => evaluateExpression('pow(2, -1001)')).toThrow(/Exponents are limited/);
    expect(evaluateExpression('2 ** 10')).toBe(1024);
    expect(evaluateExpression('pow(10, 3)')).toBe(1000);
  });
});

describe('time', () => {
  it('is limited per evaluation', () => {
    // A function from the scope that takes 10 ms, called twenty times.
    const slow = () => {
      const end = performance.now() + 10;
      while (performance.now() < end) {
        // busy
      }
      return 1;
    };
    const expression = Array.from({ length: 20 }, () => 'slow()').join(' + ');
    const { error, ms } = timed(() => evaluateExpression(expression, { extras: { slow } }));
    expect(error).toBeInstanceOf(ExpressionError);
    expect((error as Error).message).toMatch(/took longer than 100 ms/);
    expect(ms).toBeLessThan(150);
  });
});

describe('the render budget (G-14)', () => {
  const scope = Object.assign(Object.create(null) as Record<string, unknown>, builtInFunctions);
  // About 10 ms of work per part, well inside each expression's own 100 ms.
  const grow = 'replace(replace(replace(replace(replace("aaaaaaaaaa","a","aaaaaaaaaa"),"a","aaaaaaaaaa"),"a","aaaaaaaaaa"),"a","aaaaaaaaaa"),"a",concat("aaaaaaaa",""))';
  const many = Array(200).fill(`{{ len(${grow}) }}`).join(',');

  it('stops a template of many expressions at maxRenderMs, however small each one is', () => {
    const started = performance.now();
    expect(() => renderTemplate(many, { scope, maxRenderMs: 50 })).toThrow(/longer than 50 ms/);
    expect(performance.now() - started).toBeLessThan(400);
  });

  it('names the render’s budget when it runs out inside an expression', () => {
    // One call takes 30 ms of a 10 ms render: the expression's own limit was
    // cut to what the render had left, and it said “longer than 9.99 ms”.
    const slow = () => {
      const until = performance.now() + 30;
      while (performance.now() < until) {
        /* spin */
      }
      return 1;
    };
    const slowScope = Object.assign(Object.create(null) as Record<string, unknown>, builtInFunctions, { slow });
    expect(() => renderTemplate('{{ slow() + 1 }}', { scope: slowScope, maxRenderMs: 10 })).toThrow(/^The template took longer than 10 ms$/);
    expect(() => templateValue('{{ slow() + 1 }}', { scope: slowScope, maxRenderMs: 10 })).toThrow(/^The template took longer than 10 ms$/);
  });

  it('shares the budget with a lone expression, and leaves a quick template alone', () => {
    expect(() => templateValue(`{{ len(${grow}) + len(${grow}) + len(${grow}) + len(${grow}) }}`, { scope, maxRenderMs: 1 })).toThrow(ExpressionError);
    expect(renderTemplate('{{ 1 + 1 }} and {{ upper("a") }}', { scope, maxRenderMs: 50 })).toBe('2 and A');
  });
});

describe('conversions within the budgets (F-15)', () => {
  // A thousand texts of 10,000 characters: 10 MB of text joined.
  const big = Array.from({ length: 1_000 }, () => 'x'.repeat(10_000));
  const nested = [big, big, big];

  it.each([
    ['json(list)', 'json'],
    ['list + ""', 'longer than'],
    ['list < "y"', 'longer than'],
    ['list == "x"', 'longer than'],
    ['list - 1', 'longer than'],
    ['-list', 'longer than'],
    ['upper(list)', 'longer than'],
    ['len(toString(list))', 'longer than'],
    ['contains("x", list)', 'longer than'],
    ['join(nested, "")', 'longer than'],
    ['values[list]', 'longer than'],
  ])('%s is refused before it builds the text', (expression) => {
    const { ms, error } = timed(() => evaluateExpression(expression, { values: { list: big, nested } }));
    expect(error, expression).toBeInstanceOf(ExpressionError);
    expect((error as Error).message).toMatch(/longer than/);
    expect(ms, expression).toBeLessThan(500);
  });

  it('stops at the limit, never reaching what lies past it', () => {
    for (const expression of ['list + ""', 'json(list)', 'upper(list)', 'toString(list)', 'join([list], "")', 'list < "y"', 'json([[list]])']) {
      let reached = false;
      const past = { toString: () => ((reached = true), ''), toJSON: () => ((reached = true), '') };
      const half = 'x'.repeat(MAX_STRING_LENGTH / 2 + 1);
      expect(() => evaluateExpression(expression, { values: { list: [half, half, past] } }), expression).toThrow(/longer than/);
      expect(reached, expression).toBe(false);
    }
  });

  it('refuses json() of a value that refers to itself', () => {
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    expect(() => evaluateExpression('json(v)', { values: { v: cycle } })).toThrow(ExpressionError);
  });

  it('converts as JavaScript does below the limit', () => {
    const values = { list: [1, [2, [3]], null, 'a'], when: new Date('2026-01-02T03:04:05Z'), obj: { a: 1, b: undefined, c: [undefined, () => 1] } };
    const run = (expression: string) => evaluateExpression(expression, { values });
    expect(run('list + ""')).toBe(String(values.list));
    expect(run('json(list)')).toBe(JSON.stringify(values.list));
    expect(run('json(obj)')).toBe(JSON.stringify(values.obj));
    expect(run('json(when)')).toBe(JSON.stringify(values.when));
    expect(run('when < 2000000000000')).toBe(true);
    expect(run('list == list')).toBe(true);
    expect(run('[1] == [1]')).toBe(false);
    expect(run('[2] - 1')).toBe(1);
    expect(run('join(list, "-")')).toBe('1-2,3--a');
    expect(run('values[["list"]]')).toEqual(values.list);
    expect(renderTemplate('{{ list }}', { scope: values })).toBe(JSON.stringify(values.list));
  });
});
