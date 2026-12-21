import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { computedValue, computeFieldValue, setExpressionEvaluator } from './computedEngine';
// The real evaluator, from source. Core does not depend on the package — a
// host installs it — but what a form computes is decided by the two together,
// and that is what these check.
import { evaluateExpression } from '../../../expressions/src/index';

/**
 * Inside a form, expressions mean what `@kraftwizard/expressions` says (CORE-10).
 *
 * Core passed a function table of its own as `extras`, spread over the
 * package's functions and over the field values: 17 names collided with
 * different meanings. `sum(prices)` over [10, 20, 30] was 60 in the package
 * and its tests and 0 in a real form; `min` was Infinity and `avg` 0
 * (probe P18). A field named `currency`, `count`, `first`, `number` or `today`
 * could not be read at all (probe P19).
 */

beforeAll(() => setExpressionEvaluator(evaluateExpression));
afterAll(() => setExpressionEvaluator(null));

const compute = (expression: string, values: Record<string, unknown>) =>
  computeFieldValue({ expression, dependencies: [] }, { values, field: { id: 'out', type: 'text' } });

const values = { prices: [10, 20, 30], tags: ['a', 'b'], dotted: 'a.b' };

describe('the functions an expression calls (probe P18)', () => {
  it.each([
    ['sum(prices)', 60],
    // min and max take separate numbers, not a list.
    ['min(10, 20, 30)', 10],
    ['max(10, 20, 30)', 30],
    ['avg(prices)', 20],
    ['count(prices)', 3],
    ['join(tags, "-")', 'a-b'],
    // Core's `replace` compiled the search text as a regular expression.
    ['replace(dotted, ".", "!")', 'a!b'],
    ['round(2.5)', 3],
  ])('%s → %j, as in the expressions package', (expression, expected) => {
    expect(compute(expression, values)).toEqual(expected);
    expect(compute(expression, values)).toEqual(evaluateExpression(expression, { values }));
  });
});

describe('fields named like a function (probe P19)', () => {
  it.each(['currency', 'number', 'count', 'first', 'today', 'sum'])('reaches a field named %s', (name) => {
    expect(compute(name, { [name]: 'the field' })).toBe('the field');
  });
});

describe('reading other fields (CORE-37)', () => {
  it('$() takes a field id or name', async () => {
    const { createFormStore } = await import('../store/formStore');
    const { FieldTypeRegistry } = await import('../registry/descriptor');
    const registry = new FieldTypeRegistry();
    registry.register({ type: 'number', component: (() => null) as never, label: 'Number', category: 'field', defaultValue: 0 });
    const store = createFormStore(
      {
        id: 'f',
        version: '1',
        fields: [
          { id: 'f1', name: 'price', type: 'number', defaultValue: 10 },
          { id: 'f2', name: 'byId', type: 'number', computed: { expression: '$("f1") * 2' } },
          { id: 'f3', name: 'byName', type: 'number', computed: { expression: '$("price") * 3' } },
        ],
      },
      { registry }
    );
    expect(store.getState().values).toMatchObject({ byId: 20, byName: 30 });
  });
});

describe('a formula waiting on a blank', () => {
  it('reads a value of only spaces as blank, as `required` does', () => {
    const field = { id: 'y', name: 'y', type: 'number', computed: { expression: 'x * 2', blankWhen: ['x'] } };
    expect(computedValue(field, { x: '   ' })).toBeNull();
    expect(computedValue(field, { x: 2 })).toBe(4);
  });
});
