import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { builtInFieldTypes } from '../register';

/**
 * Seeded schemas no one would write on purpose, for the fuzz tests: deep
 * nesting, reserved names, unknown types and props of the wrong type.
 */

/** mulberry32: a small seeded generator, so every run draws the same schemas. */
export function generator(seed: number) {
  let state = seed;
  const next = () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)];
  return { next, pick, chance: (p: number) => next() < p };
}

const NAMES = ['email', 'constructor', '__proto__', 'toString', 'a.b', '', ' ', 'x'.repeat(200), '😀', 'name', 'name'];
const ODD_VALUES: unknown[] = [null, undefined, 0, -1, 1e9, NaN, '', 'text', true, [], [1, 'two', null], {}, { nested: { deep: 1 } }, '<script>x</script>'];
const PROP_KEYS = ['label', 'placeholder', 'options', 'min', 'max', 'rows', 'cols', 'lines', 'maxLength', 'step', 'items', 'columns', 'content', 'icon', 'href', 'src', 'format', 'currency', 'decimalPlaces', 'maxSize', 'headingLevel', 'required', 'disabled', 'value', 'defaultTab', 'optionsUrl'];
const OPERATORS = ['equals', 'notEquals', 'contains', 'greaterThan', 'isEmpty', 'matches', 'between', 'nonsense'];
const ACTIONS = ['show', 'hide', 'enable', 'disable', 'setValue', 'setProps', 'explode'];
const RULES = ['required', 'email', 'minLength', 'pattern', 'min', 'custom', 'unknownRule'];

function randomField(r: ReturnType<typeof generator>, depth: number, index: number): FieldDefinition {
  const type = r.chance(0.1) ? r.pick(['noSuchType', '', 'Text', 'constructor']) : r.pick(builtInFieldTypes);
  const props: Record<string, unknown> = {};
  for (let i = 0; i < 4; i += 1) props[r.pick(PROP_KEYS)] = r.pick(ODD_VALUES);
  if (r.chance(0.5)) props.label = `Field ${index}`;
  const field: Record<string, unknown> = { id: r.chance(0.05) ? 'dup' : `f${depth}-${index}`, type, props };
  if (r.chance(0.7)) field.name = r.pick(NAMES);
  if (r.chance(0.2)) {
    field.conditions = [
      { when: { field: r.pick(NAMES), operator: r.pick(OPERATORS), value: r.pick(ODD_VALUES) }, then: { action: r.pick(ACTIONS), value: r.pick(ODD_VALUES) } },
    ];
  }
  if (r.chance(0.2)) field.validation = [{ type: r.pick(RULES), value: r.pick(ODD_VALUES), message: r.pick(['', 'Bad', null]) }];
  if (r.chance(0.1)) field.computed = { expression: r.pick(['1 +', 'a * 2', 'self', '"x".repeat(9)', '(((((1)))))']) };
  if (r.chance(0.1)) field.style = { position: 'fixed', width: r.pick(ODD_VALUES) };
  if (depth < 6 && r.chance(0.35)) {
    field.children = Array.from({ length: 1 + Math.floor(r.next() * 3) }, (_, i) => randomField(r, depth + 1, i));
  }
  return field as unknown as FieldDefinition;
}

export function randomSchema(seed: number): FormSchema {
  const r = generator(seed);
  return {
    id: `fuzz-${seed}`,
    version: '1',
    settings: r.chance(0.3) ? { direction: r.pick(['rtl', 'ltr', 'sideways' as never]), theme: r.pick(['dark', { primary: 'red; x' }, 7 as never]) } : undefined,
    fields: Array.from({ length: 2 + Math.floor(r.next() * 6) }, (_, i) => randomField(r, 0, i)),
  };
}

export const SEEDS = Array.from({ length: 150 }, (_, i) => 1000 + i * 7919);

