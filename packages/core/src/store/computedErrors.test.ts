import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { createFormStore } from './formStore';
import { setExpressionEvaluator } from '../engine/computedEngine';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { ComputedSpec, FormSchema } from '../types/schema';

/**
 * A computed field whose expression fails (CORE-28). Evaluation swallowed
 * the error, so `onError` and `defaultValue` never applied and the field
 * kept its last good value — which was then submitted as current.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'number', component: (() => null) as never, label: 'Number', category: 'field', defaultValue: 1 });

beforeAll(() =>
  // "10 / qty", failing on 0 as a lookup or a budget might.
  setExpressionEvaluator((_, { values }) => {
    if (values.qty === 0) throw new Error('division by zero');
    return 10 / Number(values.qty);
  })
);
afterAll(() => setExpressionEvaluator(null));
afterEach(() => vi.restoreAllMocks());

const perItem = (computed: Partial<ComputedSpec>) => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const schema: FormSchema = {
    id: 'f',
    version: '1',
    fields: [
      { id: 'q', name: 'qty', type: 'number' },
      { id: 'p', name: 'per', type: 'number', computed: { expression: '10 / qty', ...computed } },
    ],
  };
  const store = createFormStore(schema, { registry });
  expect(store.getState().values.per).toBe(10);
  store.getState().setValue('qty', 0);
  return store.getState().values.per;
};

describe('a computed field whose expression fails', () => {
  it('falls back to null by default, not to its last value', () => {
    expect(perItem({})).toBeNull();
  });

  it('takes its defaultValue', () => {
    expect(perItem({ defaultValue: 0 })).toBe(0);
  });

  it("is null with onError: 'null'", () => {
    expect(perItem({ onError: 'null', defaultValue: 0 })).toBeNull();
  });

  it("keeps its value with onError: 'throw', and says so", () => {
    expect(perItem({ onError: 'throw' })).toBe(10);
    expect(console.error).toHaveBeenCalled();
  });
});
