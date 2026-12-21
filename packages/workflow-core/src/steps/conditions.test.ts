import { describe, expect, it } from 'vitest';
import { compare } from './conditions';

describe('is empty and is not empty', () => {
  it.each([
    [undefined, true],
    [null, true],
    ['', true],
    ['   ', true],
    ['\t\n', true],
    [[], true],
    [['  '], true],
    [['', null, '  '], true],
    [{}, true],
    [' a ', false],
    [0, false],
    [false, false],
    [['', 'x'], false],
    [[false], false],
    [[0], false],
    [[{ sku: '' }], false],
    [[{}, ' '], false],
    [[[]], false],
    [{ start: '' }, false],
  ])('reads %j as empty: %s', (value, empty) => {
    expect(compare('empty', value, undefined)).toBe(empty);
    expect(compare('notEmpty', value, undefined)).toBe(!empty);
  });
});
