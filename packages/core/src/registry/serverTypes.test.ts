import { describe, it, expect } from 'vitest';
import { builtInTypeFacts, builtInTypeFactsOf } from './serverTypes';

/**
 * The rules core knows each built-in type implies from its props (F-01), so
 * a server checks them without the components. The components test that
 * theirs are these; this is what the rules are.
 */

const rules = (type: string, props: Record<string, unknown>) => builtInTypeFactsOf(type)?.impliedRules?.(props) ?? [];

describe('the built-in types’ implied rules', () => {
  it('limit text by length and pattern, numbers given as numbers or as text', () => {
    expect(rules('text', { minLength: 2, maxLength: '10', pattern: '^a' })).toEqual([
      { type: 'minLength', value: 2 },
      { type: 'maxLength', value: 10 },
      { type: 'pattern', value: '^a' },
    ]);
    expect(rules('textarea', { minLength: '', maxLength: 'many', pattern: '' })).toEqual([]);
    expect(rules('password', { minLength: Number.NaN })).toEqual([]);
  });

  it('limit numbers by min and max', () => {
    expect(rules('number', { min: 0, max: '5' })).toEqual([
      { type: 'min', value: 0 },
      { type: 'max', value: 5 },
    ]);
    expect(rules('slider', {})).toEqual([]);
  });

  it('limit dates by their bounds, today included', () => {
    expect(rules('date', { minDate: '2026-01-01', maxDate: '2026-12-31' })).toEqual([
      { type: 'minDate', value: '2026-01-01' },
      { type: 'maxDate', value: '2026-12-31' },
    ]);
    expect(rules('datetime', { disablePast: true, disableFuture: true })).toEqual([
      { type: 'minDate', value: 'today' },
      { type: 'maxDate', value: 'today' },
    ]);
    expect(rules('dateRange', { minDate: '' })).toEqual([]);
  });

  it('hold a pattern format to all its positions, by its own slot character', () => {
    expect(rules('patternFormat', { format: '(###) ###' })).toEqual([{ type: 'minLength', value: 6 }]);
    expect(rules('patternFormat', { format: '__-__', patternChar: '_' })).toEqual([{ type: 'minLength', value: 4 }]);
    expect(rules('patternFormat', { format: '###', patternChar: 'xx' })).toEqual([{ type: 'minLength', value: 3 }]);
    expect(rules('patternFormat', {})).toEqual([]);
  });

  it('hold a repeater and a table to their minimum items', () => {
    expect(rules('repeater', { minItems: 2 })).toEqual([{ type: 'minLength', value: 2 }]);
    expect(rules('table', { minRows: '0' })).toEqual([]);
  });

  it('are found by a type’s name or alias, and not for a type core does not know', () => {
    expect(builtInTypeFactsOf('dropdown')).toBe(builtInTypeFacts.select);
    expect(builtInTypeFactsOf('select')).toBe(builtInTypeFacts.select);
    expect(builtInTypeFactsOf('rating-stars')).toBeUndefined();
    expect(builtInTypeFactsOf('constructor')).toBeUndefined();
  });
});
