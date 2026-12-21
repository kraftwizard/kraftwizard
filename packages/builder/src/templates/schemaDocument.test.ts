import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv';
import { templates } from './index';
// The public site's example forms: plain data, typed against core.
import { examples } from '../../../demo/src/data/exampleSchemas';
import { RECIPES } from '../../../demo/src/data/recipes';

/**
 * Every shipped template, and every example form and recipe on the public site, is a
 * valid form by the JSON Schema that core publishes (ARCH-05), so the schema
 * cannot drift into rejecting real forms.
 */

const document = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'core', 'schema.json'), 'utf8'));
const validate = new Ajv({ allErrors: true }).compile(document);

describe('the shipped templates', () => {
  it.each(templates.map((template) => [template.name, template.schema] as const))('%s matches the JSON Schema', (_, schema) => {
    validate(schema);
    expect((validate.errors ?? []).map((error) => `${error.dataPath} ${error.message}`)).toEqual([]);
  });
});

describe('the demo site’s example forms', () => {
  it.each(examples.map((example) => [example.title, example.schema] as const))('%s matches the JSON Schema', (_, schema) => {
    validate(schema);
    expect((validate.errors ?? []).map((error) => `${error.dataPath} ${error.message}`)).toEqual([]);
  });
});

describe('the demo site’s recipes', () => {
  it.each(Object.values(RECIPES).map((recipe) => [recipe.file, recipe.schema] as const))('%s matches the JSON Schema', (_, schema) => {
    validate(schema);
    expect((validate.errors ?? []).map((error) => `${error.dataPath} ${error.message}`)).toEqual([]);
  });
});
