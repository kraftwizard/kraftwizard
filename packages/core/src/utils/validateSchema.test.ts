import { describe, it, expect, beforeEach } from 'vitest';
import { validateSchema } from './validateSchema';
import { migrateSchema, SCHEMA_FORMAT_VERSION } from './migrateSchema';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema } from '../types/schema';

/**
 * A schema is data from a database, an API or another user, and nothing
 * checked it (ARCH-05): duplicate names, unknown rule types, missing
 * `fields`, bad props and reference cycles all surfaced as misbehaviour
 * somewhere else — a required field that never validated, a form that would
 * not render. `validateSchema` says what is wrong, and where.
 */

let registry: FieldTypeRegistry;
beforeEach(() => {
  registry = new FieldTypeRegistry();
  const stub = (() => null) as never;
  registry.register({ type: 'text', component: stub, label: 'Text', category: 'field' });
  registry.register({
    type: 'repeater',
    component: stub,
    label: 'Repeater',
    category: 'advanced',
    isContainer: true,
    ownsChildValues: true,
  });
  registry.register({ type: 'panel', component: stub, label: 'Panel', category: 'structure', isInput: false, isContainer: true });
});

const schemaOf = (fields: unknown[]): FormSchema => ({ id: 'f', version: '1', fields }) as FormSchema;
const codes = (schema: unknown) => validateSchema(schema, { registry }).issues.map((issue) => issue.code);

describe('validateSchema', () => {
  it('accepts a sound schema', () => {
    const result = validateSchema(
      schemaOf([
        { id: 'a', name: 'email', type: 'text', props: { required: true }, validation: [{ type: 'pattern', value: '@' }] },
        {
          id: 'b',
          name: 'note',
          type: 'text',
          conditions: [{ when: { field: 'email', operator: 'isNotEmpty' }, then: { action: 'show' } }],
        },
      ]),
      { registry }
    );
    expect(result).toEqual({ valid: true, issues: [] });
  });

  it.each([
    ['not an object', 'hello', 'not-an-object'],
    ['no field list (an API envelope)', { data: { fields: [] } }, 'missing-fields'],
    ['a field without an id', schemaOf([{ type: 'text' }]), 'field-shape'],
    ['props that are not an object', schemaOf([{ id: 'a', type: 'text', props: 'abc' }]), 'field-shape'],
  ])('reports %s', (_name, schema, code) => {
    const result = validateSchema(schema, { registry });
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain(code);
  });

  it('reports two fields with one name, which would share a value (probe P10)', () => {
    const result = validateSchema(
      schemaOf([
        { id: 'a', name: 'email', type: 'text', props: { required: true } },
        { id: 'b', name: 'email', type: 'text' },
      ]),
      { registry }
    );
    expect(result.valid).toBe(false);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ code: 'duplicate-key', path: 'fields[1].name', severity: 'error' })
    );
  });

  it('keeps a repeater’s item fields in their own key space', () => {
    expect(
      codes(
        schemaOf([
          { id: 'n', name: 'name', type: 'text' },
          { id: 'r', name: 'people', type: 'repeater', children: [{ id: 'pn', name: 'name', type: 'text' }] },
        ])
      )
    ).toEqual([]);
  });

  it('reports duplicate ids', () => {
    expect(codes(schemaOf([{ id: 'a', type: 'text' }, { id: 'a', name: 'other', type: 'text' }]))).toContain(
      'duplicate-id'
    );
  });

  it('reports a name that collides with an object built-in (probe P11)', () => {
    expect(codes(schemaOf([{ id: 'a', name: 'constructor', type: 'text' }]))).toContain('reserved-key');
    expect(codes(schemaOf([{ id: '__proto__', type: 'text' }]))).toContain('reserved-key');
  });

  it('reports a rule type nothing implements (probe P9)', () => {
    const issues = validateSchema(
      schemaOf([{ id: 'a', name: 'a', type: 'text', validation: [{ type: 'requird' }] }]),
      { registry }
    ).issues;
    expect(issues).toContainEqual(expect.objectContaining({ code: 'unknown-rule', path: 'fields[0].validation[0]' }));
  });

  it('reports an unregistered type, an unknown operator or action, and a reference to no field', () => {
    expect(
      codes(
        schemaOf([
          { id: 'a', name: 'a', type: 'multiSelect' },
          {
            id: 'b',
            name: 'b',
            type: 'text',
            conditions: [
              { when: { field: 'a', operator: 'between' }, then: { action: 'show' } },
              { when: { field: 'a', operator: 'equals', value: 1 }, then: { action: 'explode' } },
              { when: { field: 'nobody', operator: 'isEmpty' }, then: { action: 'hide' } },
            ],
          },
        ])
      )
    ).toEqual(['unknown-type', 'unknown-operator', 'unknown-action', 'unknown-reference']);
  });

  it('reports computed fields whose declared dependencies loop', () => {
    expect(
      codes(
        schemaOf([
          { id: 'a', name: 'a', type: 'text', computed: { expression: 'b + 1', dependencies: ['b'] } },
          { id: 'b', name: 'b', type: 'text', computed: { expression: 'a + 1', dependencies: ['a'] } },
        ])
      )
    ).toContain('computed-cycle');
  });

  it('does not overflow the stack on hostile nesting', () => {
    let deep: Record<string, unknown> = { id: 'leaf', type: 'text' };
    for (let i = 0; i < 5000; i++) deep = { id: `p${i}`, type: 'panel', children: [deep] };
    expect(() => validateSchema(schemaOf([deep]), { registry })).not.toThrow();
    expect(codes(schemaOf([deep]))).toContain('too-deep');
  });
});

describe('migrateSchema', () => {
  it('brings an unversioned schema up to the current format', () => {
    const migrated = migrateSchema(
      schemaOf([
        { id: 'a', name: 'tags', type: 'multiSelect' },
        { id: 'b', name: 'bio', type: 'richText' },
        {
          id: 'c',
          name: 'when',
          type: 'dateTime',
          conditions: [
            {
              when: {
                field: 'a',
                operator: 'greaterThan',
                value: 1,
                and: [{ field: 'b', operator: 'lessThanOrEquals', value: 2 }],
              },
              then: { action: 'show' },
            },
          ],
        },
      ])
    );
    expect(migrated.formatVersion).toBe(SCHEMA_FORMAT_VERSION);
    expect(migrated.fields.map((f) => f.type)).toEqual(['multiselect', 'richtext', 'datetime']);
    expect(migrated.fields[2].conditions![0].when).toMatchObject({
      operator: 'gt',
      and: [{ operator: 'lte' }],
    });
  });

  it('returns a current schema unchanged, and does not touch its input', () => {
    const current = { ...schemaOf([{ id: 'a', type: 'multiSelect' }]), formatVersion: SCHEMA_FORMAT_VERSION };
    expect(migrateSchema(current)).toBe(current);

    const old = schemaOf([{ id: 'a', type: 'multiSelect' }]);
    migrateSchema(old);
    expect(old.fields[0].type).toBe('multiSelect');
  });

  it('moves a repeater template from `props.fields` to `children`, at any depth (CORE-16)', () => {
    const template = [{ id: 'sku', name: 'sku', type: 'text' }];
    const current = {
      ...schemaOf([
        { id: 'p', type: 'panel', children: [{ id: 'r', name: 'lines', type: 'repeater', props: { fields: template, minItems: 1 } }] },
      ]),
      formatVersion: SCHEMA_FORMAT_VERSION,
    };
    const migrated = migrateSchema(current);
    const repeater = migrated.fields[0].children![0];
    expect(repeater.children).toBe(template);
    expect(repeater.props).toEqual({ minItems: 1 });
    // The input is left as it was.
    expect((current.fields[0].children![0].props as { fields?: unknown }).fields).toBe(template);
  });

  it('moves a rule branch onto the field its `target` names (CORE-15)', () => {
    const when = { field: 'country', operator: 'equals' as const, value: 'UK' };
    const current = {
      ...schemaOf([
        {
          id: 'c',
          name: 'country',
          type: 'text',
          conditions: [
            { when, then: { action: 'hide' as const, target: 'state' } },
            { when, then: { action: 'disable' as const, target: 'zip' }, else: { action: 'disable' as const } },
            { when, then: { action: 'show' as const, target: 'c' } },
            { when, then: { action: 'hide' as const, target: 'nowhere' } },
          ],
        },
        { id: 's', name: 'state', type: 'text', conditions: [{ when, then: { action: 'disable' as const } }] },
        { id: 'p', type: 'panel', children: [{ id: 'z', name: 'zip', type: 'text' }] },
      ]),
      formatVersion: SCHEMA_FORMAT_VERSION,
    };
    const [country, state, panel] = migrateSchema(current).fields;

    // State keeps its own rule first, then gains the one aimed at it.
    expect(state.conditions).toEqual([
      { when, then: { action: 'disable' } },
      { when, then: { action: 'hide' } },
    ]);
    expect(panel.children![0].conditions).toEqual([{ when, then: { action: 'disable' } }]);
    // Country keeps the `else` aimed at itself, the rule naming itself without
    // the target, and the one naming no field as written.
    expect(country.conditions).toEqual([
      { when, else: { action: 'disable' } },
      { when, then: { action: 'show' } },
      { when, then: { action: 'hide', target: 'nowhere' } },
    ]);
  });

  it('reports a rule target that names no field', () => {
    const { issues } = validateSchema(
      schemaOf([
        {
          id: 'c',
          type: 'text',
          conditions: [{ when: { field: 'c', operator: 'equals', value: 1 }, then: { action: 'hide', target: 'gone' } }],
        },
      ])
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ code: 'unknown-reference', path: 'fields[0].conditions[0].then.target' })
    );
  });

  it('keeps a repeater’s own children over `props.fields`', () => {
    const current = {
      ...schemaOf([
        {
          id: 'r',
          name: 'lines',
          type: 'repeater',
          props: { fields: [{ id: 'old', type: 'text' }] },
          children: [{ id: 'new', type: 'text' }],
        },
      ]),
      formatVersion: SCHEMA_FORMAT_VERSION,
    };
    expect(migrateSchema(current)).toBe(current);
  });
});
