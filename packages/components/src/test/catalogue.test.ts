import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { builtInDescriptors, builtInTypeFacts, PROPERTIES, supportsFor } from '../catalogue';
import { builtInDescriptors as registered, builtInFieldTypes } from '../register';

/**
 * The built-in types as data, where the components can't load: a server reads
 * this entry to know what a form may hold. It has to say what the registered
 * descriptors say, and to load without React.
 */
describe('the field catalogue', () => {
  const data = new Map(builtInDescriptors.map((d) => [d.type, d]));

  it('lists every registered type, and no others, in the same order', () => {
    expect(builtInDescriptors.map((d) => d.type)).toEqual(registered.map((d) => d.type));
  });

  it('says what the registered descriptors say, but for what needs a component', () => {
    for (const { component, ...descriptor } of registered) {
      expect(component, descriptor.type).toBeDefined();
      const entry = data.get(descriptor.type)!;
      expect(entry).not.toHaveProperty('component');
      for (const key of ['label', 'category', 'icon', 'aliases', 'isInput', 'isContainer', 'ownsChildLayout', 'allowedChildTypes', 'allowedParentTypes', 'defaultProps', 'properties', 'supports'] as const) {
        expect(entry[key], `${descriptor.type}.${key}`).toEqual(descriptor[key]);
      }
    }
  });

  it('has each type’s settings, its shared ones and its facts', () => {
    const table = data.get('table')!;
    expect(table.properties).toBe(PROPERTIES.table);
    expect(table.properties?.map((p) => p.key)).toContain('columns');
    expect(table.supports).toEqual(supportsFor('table', true));
    expect(builtInTypeFacts.table.kind).toBe('records');
  });

  it('knows every registered name, and each is in the facts a server checks with', () => {
    const names = new Set(builtInDescriptors.flatMap((d) => [d.type, ...(d.aliases ?? [])]));
    expect([...names].sort()).toEqual([...builtInFieldTypes].sort());
  });

  it('can’t be edited by a tool that reads it', () => {
    expect(Object.isFrozen(builtInDescriptors)).toBe(true);
    expect(Object.isFrozen(builtInDescriptors[0])).toBe(true);
  });
});

describe('the catalogue as built', () => {
  const dist = (file: string) => readFileSync(join(__dirname, '..', '..', 'dist', file), 'utf8');

  it.each(['catalogue.js', 'catalogue.cjs'])('%s has no "use client", and imports only core’s server entry', (file) => {
    const code = dist(file);
    expect(code).not.toMatch(/^["']use client["']/);
    expect(code).not.toMatch(/createElement|jsx/);
    const imports = [...code.matchAll(/(?:from\s+|require\()["']([^"']+)["']/g)].map((m) => m[1]);
    expect([...new Set(imports)]).toEqual(['@kraftwizard/forms-core/server/validate']);
  });

  it('holds no component or formatter by accident: it stays small', () => {
    expect(dist('catalogue.js').length).toBeLessThan(80_000);
  });
});
