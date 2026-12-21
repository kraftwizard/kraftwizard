import { describe, it, expect, beforeAll } from 'vitest';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { defaultValueKind, migrateDefaultValues, normalizeDefaultValue } from './defaultValues';

/**
 * The designer used to store every default as a string: a checkbox default
 * of "false" was truthy and rendered ticked, and a number default of "5"
 * concatenated in `subtotal + tax`.
 */

beforeAll(() => registerAllComponents());

describe('defaultValueKind', () => {
  it.each([
    ['checkbox', 'boolean'],
    ['toggle', 'boolean'], // alias of switch
    ['number', 'number'],
    ['select', 'option'],
    ['checkboxGroup', 'options'],
    ['date', 'date'],
    ['text', 'text'],
    ['file', null],
    ['heading', null], // holds no value
  ])('%s → %s', (type, kind) => {
    expect(defaultValueKind(type)).toBe(kind);
  });
});

describe('normalizeDefaultValue', () => {
  it.each([
    ['checkbox', 'false', undefined],
    ['checkbox', 'true', true],
    ['checkbox', 'TRUE ', true],
    ['checkbox', false, undefined],
    ['number', '5', 5],
    ['number', '2.5', 2.5],
    ['number', 'abc', undefined],
    ['number', '', undefined],
    ['number', 0, 0],
    ['checkboxGroup', 'a, b,,c', ['a', 'b', 'c']],
    ['text', '', undefined],
    ['text', 'hello', 'hello'],
  ])('%s: %j → %j', (type, value, expected) => {
    expect(normalizeDefaultValue(type, value)).toEqual(expected);
  });
});

describe('migrateDefaultValues', () => {
  it('repairs saved string defaults throughout the tree', () => {
    const fields: FieldDefinition[] = [
      { id: 'agree', type: 'checkbox', defaultValue: 'false' },
      {
        id: 'box',
        type: 'container',
        children: [{ id: 'qty', type: 'number', defaultValue: '3' }],
      },
    ];

    const [agree, box] = migrateDefaultValues(fields);

    expect(agree).not.toHaveProperty('defaultValue');
    expect(box.children![0].defaultValue).toBe(3);
  });

  it('returns untouched fields by reference', () => {
    const fields: FieldDefinition[] = [
      { id: 'a', type: 'text', defaultValue: 'hi' },
      { id: 'box', type: 'container', children: [{ id: 'b', type: 'text' }] },
    ];
    const migrated = migrateDefaultValues(fields);
    expect(migrated[0]).toBe(fields[0]);
    expect(migrated[1]).toBe(fields[1]);
  });
});
