import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { computedValue, setExpressionEvaluator } from './computedEngine';
import { evaluateExpression } from '../../../expressions/src';

/**
 * `$()` reads a field's value, never the prototype chain (F-16).
 * `$("constructor")` was the Object function and `$("__proto__")`
 * Object.prototype: `$("constructor").keys` handed an expression the
 * host's Object.keys.
 */

beforeAll(() => setExpressionEvaluator(evaluateExpression));
afterAll(() => setExpressionEvaluator(null));

const compute = (expression: string, values: Record<string, unknown> = { a: 1 }) =>
  computedValue({ id: 'c', name: 'c', type: 'text', computed: { expression } }, values);

describe('$() (F-16)', () => {
  it.each(['$("constructor")', '$("__proto__")', '$("hasOwnProperty")', '$("toString")', '$("valueOf")'])('%s reads nothing', (expression) => {
    expect(compute(expression)).toBeUndefined();
  });

  it('cannot reach a prototype method through what it reads', () => {
    for (const expression of ['$("constructor").assign', '$("constructor").keys', 'len($("constructor").keys)', '$("__proto__").hasOwnProperty']) {
      const value = compute(expression);
      expect(typeof value, expression).not.toBe('function');
    }
  });

  it('still reads a field by name, and one whose name is a word the language uses', () => {
    expect(compute('$("a") + 1')).toBe(2);
    expect(compute('$("first name")', { 'first name': 'Ada' })).toBe('Ada');
  });
});
