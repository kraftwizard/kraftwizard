import { describe, it, expect } from 'vitest';
import { builtInTypeFacts, resolveDefaultValue } from '@kraftwizard/forms-core';
import { builtInDescriptors } from '../register';

/**
 * Core's table of the built-in types (`builtInTypeFacts`), which a server
 * checks submissions with, says what the registered components say: the
 * same types, aliases, inputs, empty values and implied rules (F-01).
 */

describe('the built-in types a server knows', () => {
  it('are the registered ones, by name and alias', () => {
    expect(Object.keys(builtInTypeFacts).sort()).toEqual(builtInDescriptors.map((d) => d.type).sort());
    for (const d of builtInDescriptors) {
      expect(builtInTypeFacts[d.type].aliases ?? [], d.type).toEqual(d.aliases ?? []);
    }
  });

  it('hold input where the components do, starting from the same simple values', () => {
    for (const d of builtInDescriptors) {
      const facts = builtInTypeFacts[d.type];
      expect(facts.isInput !== false, d.type).toBe(d.isInput !== false);
      // Where the table gives one, it is the component's; a server needs only the simple ones.
      if ('defaultValue' in facts) expect(facts.defaultValue, d.type).toEqual(resolveDefaultValue(d, {}));
      // A tick box's value is a boolean on both sides: it decides what `required` means.
      expect(typeof resolveDefaultValue(d, {}) === 'boolean', d.type).toBe(typeof facts.defaultValue === 'boolean');
    }
  });

  it('imply the components’ rules, from one definition', () => {
    for (const d of builtInDescriptors) expect(d.impliedRules, d.type).toBe(builtInTypeFacts[d.type].impliedRules);
  });

  it('give every input with a fixed shape its kind', () => {
    const shapeless = new Set(['slider', 'range', 'file']);
    for (const d of builtInDescriptors) {
      if (d.isInput === false || shapeless.has(d.type)) continue;
      expect(builtInTypeFacts[d.type].kind, d.type).toBeDefined();
    }
  });
});
