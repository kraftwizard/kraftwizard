import { describe, it, expect } from 'vitest';
import { buildRefToKeyMap, findFieldById, findFieldPath, getFieldKey, itemFieldPath } from './fieldKey';
import type { FieldDefinition } from '../types/schema';

const fields: FieldDefinition[] = [
  { id: 'a', name: 'first', type: 'text' },
  {
    id: 'panel',
    type: 'panel',
    children: [
      { id: 'b', type: 'text' },
      { id: 'c', name: 'b', type: 'text' },
    ],
  },
];

describe('field keys and lookups', () => {
  it('keys a value by name, else id', () => {
    expect(getFieldKey(fields[0])).toBe('first');
    expect(getFieldKey({ id: 'x' })).toBe('x');
  });

  it('finds fields and their index paths anywhere in the tree', () => {
    expect(findFieldById(fields, 'c')?.name).toBe('b');
    expect(findFieldById(fields, 'zzz')).toBeUndefined();
    expect(findFieldPath(fields, 'c')).toEqual([1, 1]);
    expect(findFieldPath(fields, 'zzz')).toBeUndefined();
  });

  it('paths a repeater item’s field like most form libraries', () => {
    expect(itemFieldPath('lines', 0, 'sku')).toBe('lines.0.sku');
  });

  it('resolves ids and names to value keys, names winning a collision', () => {
    const map = buildRefToKeyMap({ fields });
    expect(map.get('a')).toBe('first');
    expect(map.get('first')).toBe('first');
    // Field `c` is named "b", which is also field `b`'s id: the name wins.
    expect(map.get('b')).toBe('b');
    expect(map.get('c')).toBe('b');
  });
});
