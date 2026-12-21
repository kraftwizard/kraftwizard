import { describe, it, expect, beforeAll } from 'vitest';
import { componentRegistry, createFormStore, type FieldDefinition, type FormSchema } from '@kraftwizard/forms-core';
import { stripSensitiveValues, valueTypeOf } from '@kraftwizard/forms-core/server';
import { registerAllComponents, builtInFieldTypes } from '../register';

/**
 * One sensitive-field rule (SaaS need 24): what the renderer leaves out of an
 * unfinished response, a server leaves out too, from the server entry with no
 * components registered. Two copies of the rule — the store's and the
 * SaaS's own — had already started to differ.
 */

beforeAll(() => registerAllComponents());

describe('the sensitive-field rule', () => {
  it('knows each built-in type on the server as the registered components do', () => {
    const differ: string[] = [];
    for (const type of new Set(builtInFieldTypes)) {
      const registered = componentRegistry.get(type);
      if (!registered || registered.type !== type) continue;
      const server = valueTypeOf(type);
      if (Boolean(registered.sensitive) !== Boolean(server.sensitive)) differ.push(`${type}: sensitive`);
      if (Boolean(registered.ownsChildValues) !== Boolean(server.ownsChildValues)) differ.push(`${type}: ownsChildValues`);
      if (Boolean(registered.sectionFields) !== Boolean(server.sectionFields)) differ.push(`${type}: sectionFields`);
    }
    expect(differ).toEqual([]);
  });

  /** A deterministic generator, so a difference reproduces. */
  const random = (seed: number) => () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };

  /** A schema of nested panels, repeaters and embedded forms, sensitive here and there. */
  function schemaFor(seed: number): { schema: FormSchema; values: Record<string, unknown> } {
    const next = random(seed);
    let n = 0;
    const leaf = (): FieldDefinition => {
      const id = `f${n++}`;
      const type = ['text', 'email', 'password', 'signature', 'number'][Math.floor(next() * 5)];
      return { id, name: id, type, sensitive: next() < 0.15 || undefined, props: { label: id } };
    };
    const node = (depth: number): FieldDefinition => {
      const roll = next();
      if (depth > 2 || roll < 0.55) return leaf();
      const id = `c${n++}`;
      const sensitive = next() < 0.2 || undefined;
      const children = Array.from({ length: 1 + Math.floor(next() * 3) }, () => leaf());
      if (roll < 0.7) return { id, type: 'panel', sensitive, props: { label: id }, children: [...children, node(depth + 1)] };
      if (roll < 0.85) return { id, name: id, type: 'repeater', sensitive, props: { label: id, minItems: 2 }, children };
      return { id, name: id, type: 'embeddedForm', sensitive, props: { label: id, formSchema: { id: `${id}-s`, version: '1', fields: children } } };
    };
    const fields = Array.from({ length: 2 + Math.floor(next() * 5) }, () => node(0));

    // A value for every field, rows and sections included.
    const valueOf = (field: FieldDefinition): unknown => (field.type === 'number' ? 1 : `${field.id}-value`);
    const fill = (list: FieldDefinition[], into: Record<string, unknown>) => {
      for (const field of list) {
        if (field.type === 'repeater') {
          into[field.name!] = [0, 1].map(() => {
            const row: Record<string, unknown> = {};
            fill(field.children ?? [], row);
            return row;
          });
        } else if (field.type === 'embeddedForm') {
          const record: Record<string, unknown> = {};
          fill(((field.props?.formSchema as FormSchema).fields), record);
          into[field.name!] = record;
        } else if (field.type === 'panel') {
          fill(field.children ?? [], into);
        } else {
          into[field.name!] = valueOf(field);
        }
      }
      return into;
    };
    return { schema: { id: `s${seed}`, version: '1', fields }, values: fill(fields, {}) };
  }

  it('gives the renderer and the server the same answer for any schema', () => {
    let stripped = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const { schema, values } = schemaFor(seed);
      const store = createFormStore(schema, { registry: componentRegistry, initialValues: values });
      const server = stripSensitiveValues(schema, store.getState().values);
      expect(store.getState().getPartialValues(), `seed ${seed}`).toEqual(server);
      if (JSON.stringify(server) !== JSON.stringify(store.getState().values)) stripped++;
    }
    // The schemas exercise the rule: most of them have something to strip.
    expect(stripped).toBeGreaterThan(40);
  });
});
