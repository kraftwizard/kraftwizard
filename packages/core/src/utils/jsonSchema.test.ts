import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv';
import { ACTIONS, OPERATORS, RULE_TYPES } from './validateSchema';
import type { FormSchema } from '../types/schema';

/**
 * The JSON Schema shipped as `@kraftwizard/forms-core/schema.json` (ARCH-05).
 *
 * validateSchema() checks a form at runtime; a form file had nothing to check
 * it as it was written, in an editor or a CI step, so a wrong key, a misspelt
 * operator or a rule without a type surfaced only when the form misbehaved.
 */

const document = JSON.parse(readFileSync(join(__dirname, '..', '..', 'schema.json'), 'utf8'));
const validate = new Ajv({ allErrors: true }).compile(document);

const errorsOf = (schema: unknown) => {
  validate(schema);
  return (validate.errors ?? []).map((error) => `${error.dataPath} ${error.message}`);
};

const sound: FormSchema = {
  $schema: './node_modules/@kraftwizard/forms-core/schema.json',
  id: 'contact',
  version: '1.0.0',
  title: 'Contact',
  settings: { locale: 'en', theme: { primary: '#6d28d9' }, submitHiddenFields: false },
  fields: [
    {
      id: 'email',
      name: 'email',
      type: 'email',
      props: { label: 'Email', required: true },
      validation: [{ type: 'required' }, { type: 'pattern', value: '^\\S+@\\S+$', message: 'An email address' }],
    },
    {
      id: 'country',
      type: 'select',
      props: { label: 'Country', options: [{ label: 'Spain', value: 'es' }] },
      actions: { onChange: [{ type: 'clearField', params: { targetField: 'state' } }] },
    },
    {
      id: 'state',
      type: 'text',
      props: { label: 'State' },
      conditions: [
        {
          when: { field: 'country', operator: 'equals', value: 'us', or: [{ field: 'country', operator: 'equals', value: 'ca' }] },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    },
    {
      id: 'lines',
      type: 'repeater',
      props: { label: 'Lines' },
      children: [{ id: 'qty', type: 'number', props: { label: 'Qty' }, computed: { expression: 'price * 2' } }],
    },
  ],
};

describe('the JSON Schema', () => {
  it('accepts a sound form', () => {
    expect(errorsOf(sound)).toEqual([]);
  });

  it.each([
    ['a form without fields', { id: 'f', version: '1' }, "should have required property 'fields'"],
    ['a field without a type', { id: 'f', version: '1', fields: [{ id: 'a' }] }, "should have required property 'type'"],
    ['a misspelt operator', { id: 'f', version: '1', fields: [{ id: 'a', type: 'text', conditions: [{ when: { field: 'b', operator: 'equal' }, then: { action: 'show' } }] }] }, 'should be equal to one of the allowed values'],
    ['an unknown action', { id: 'f', version: '1', fields: [{ id: 'a', type: 'text', conditions: [{ when: { field: 'b', operator: 'equals' }, then: { action: 'reveal' } }] }] }, 'should be equal to one of the allowed values'],
    ['a rule without a type', { id: 'f', version: '1', fields: [{ id: 'a', type: 'text', validation: [{ value: 3 }] }] }, "should have required property 'type'"],
    ['an event no field fires', { id: 'f', version: '1', fields: [{ id: 'a', type: 'text', actions: { onSubmit: [] } }] }, 'should NOT have additional properties'],
    ['a computed field without an expression', { id: 'f', version: '1', fields: [{ id: 'a', type: 'text', computed: {} }] }, "should have required property 'expression'"],
  ])('rejects %s', (_, schema, message) => {
    expect(errorsOf(schema).join('\n')).toContain(message);
  });

  it('names the same operators and actions as validateSchema', () => {
    const when = document.definitions.when.properties.operator.enum;
    const action = document.definitions.conditionAction.properties.action.enum;
    expect(new Set(when)).toEqual(OPERATORS);
    expect(new Set(action)).toEqual(ACTIONS);
    // Rule types stay open (a validator can name any), but each built-in
    // one is listed in the description an editor shows.
    for (const type of RULE_TYPES) {
      expect(document.definitions.rule.properties.type.description).toContain(type);
    }
  });

  it('ships with the package', () => {
    const manifest = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8'));
    expect(manifest.exports['./schema.json']).toBe('./schema.json');
    expect(manifest.files).toContain('schema.json');
  });
});
