import { describe, it, expect } from 'vitest';
import { findOption, keyForValue, normalizeOptions, optionKey, sameOptionValue, valueForKey } from './options';

/**
 * Choice options keep their values' types, and author shorthand is accepted.
 * The choice components rely on these: Radix takes only string keys, so a
 * component keys options by position and emits the original value.
 */

const options = [
  { value: 1, label: 'One' },
  { value: 'two', label: 'Two' },
  { value: false, label: 'No' },
];

describe('matching a stored value to an option', () => {
  it('compares values, and their string forms for older saved values', () => {
    expect(sameOptionValue(1, 1)).toBe(true);
    expect(sameOptionValue('1', 1)).toBe(true);
    expect(sameOptionValue(NaN, NaN)).toBe(true);
    expect(sameOptionValue(null, 'null')).toBe(false);
    expect(sameOptionValue('undefined', undefined)).toBe(false);
    expect(sameOptionValue(2, 1)).toBe(false);
  });

  it('finds the option a value refers to', () => {
    expect(findOption(options, '1')?.label).toBe('One');
    expect(findOption(options, false)?.label).toBe('No');
    expect(findOption(options, 'three')).toBeUndefined();
  });
});

describe('positional keys', () => {
  it('map values to keys and back, keeping the value’s type', () => {
    expect(optionKey(2)).toBe('opt-2');
    expect(keyForValue(options, 'two')).toBe('opt-1');
    expect(keyForValue(options, 'missing')).toBe('');
    expect(valueForKey(options, 'opt-0')).toBe(1);
    expect(valueForKey(options, 'opt-2')).toBe(false);
  });

  it('give nothing for a key that names no option', () => {
    expect(valueForKey(options, 'opt-9')).toBeUndefined();
    expect(valueForKey(options, 'opt-x')).toBeUndefined();
  });
});

describe('normalizeOptions', () => {
  it('accepts bare strings, numbers and booleans', () => {
    expect(normalizeOptions(['Red', 2, true])).toEqual([
      { value: 'Red', label: 'Red' },
      { value: 2, label: '2' },
      { value: true, label: 'true' },
    ]);
  });

  it('keeps option objects, labelling one without a label by its value', () => {
    expect(normalizeOptions([{ value: 'a', label: 'A', disabled: true }, { value: 3 }])).toEqual([
      { value: 'a', label: 'A', disabled: true },
      { value: 3, label: '3' },
    ]);
  });

  it('drops entries that are not options, and anything that is not a list', () => {
    expect(normalizeOptions([null, undefined, {}, { label: 'no value' }, () => 1, 'ok'])).toEqual([{ value: 'ok', label: 'ok' }]);
    expect(normalizeOptions('Red,Green')).toEqual([]);
    expect(normalizeOptions(undefined)).toEqual([]);
  });
});

describe('valueForKey (CORE-38)', () => {
  it('finds no option for an empty key', () => {
    // Number('') is 0, so clearing a choice selected the first option.
    expect(valueForKey([{ value: 'a', label: 'A' }], '')).toBeUndefined();
    expect(valueForKey([{ value: 'a', label: 'A' }], 'opt-0')).toBe('a');
    expect(valueForKey([{ value: 'a', label: 'A' }], '0')).toBeUndefined();
  });
});
