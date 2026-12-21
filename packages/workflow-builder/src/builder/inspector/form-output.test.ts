/** Form-aware variables (MAP-06): the form trigger's output typed from the form's own schema. */
import { describe, expect, it } from 'vitest';
import { sampleFromSchema, schemaIssues } from '@kraftwizard/workflow-core';
import { formOutputSchema } from './form-output';

const SIGNUP = {
  id: 'signup',
  version: '1',
  fields: [
    { id: 'h1', type: 'heading', props: { label: 'Join us' } },
    { id: 'name', name: 'name', type: 'text', props: { label: 'Your name' }, validation: [{ type: 'required' }] },
    { id: 'email-1', name: 'email', type: 'email', props: { label: 'Email' } },
    {
      id: 'p1',
      type: 'panel',
      children: [
        { id: 'teamSize', name: 'teamSize', type: 'number', props: { label: 'Team size' } },
        { id: 'plan', name: 'plan', type: 'select', props: { label: 'Plan', options: [{ label: 'Pro', value: 'pro' }, { label: 'Team', value: 'team' }] } },
      ],
    },
    { id: 'terms', name: 'terms', type: 'checkbox', props: { label: 'I agree' } },
    { id: 'goals', name: 'goals', type: 'checkboxGroup', props: { options: ['grow', 'save'] } },
    { id: 'start', name: 'start', type: 'date' },
    { id: 'cv', name: 'cv', type: 'file' },
    { id: 'people', name: 'people', type: 'repeater', children: [{ id: 'pname', name: 'name', type: 'text' }, { id: 'age', name: 'age', type: 'number' }] },
    { id: 'go', type: 'button', props: { label: 'Send' } },
  ],
};

describe('form-aware trigger output (MAP-06)', () => {
  it('lists each field that holds a value, by name, with its type', () => {
    const s = formOutputSchema(SIGNUP);
    expect(Object.keys(s.properties!)).toEqual(['name', 'email', 'teamSize', 'plan', 'terms', 'goals', 'start', 'cv', 'people']);
    expect(s.properties!.name).toEqual({ type: 'string', description: 'Your name' });
    expect(s.properties!.email).toMatchObject({ type: 'string', format: 'email' });
    expect(s.properties!.teamSize).toMatchObject({ type: 'number' });
    expect(s.properties!.plan).toMatchObject({ type: 'string', enum: ['pro', 'team'] });
    expect(s.properties!.terms).toMatchObject({ type: 'boolean' });
    expect(s.properties!.goals).toMatchObject({ type: 'array', items: { type: 'string', enum: ['grow', 'save'] } });
    expect(s.properties!.start).toMatchObject({ type: 'string', format: 'date' });
    expect(s.properties!.cv).toMatchObject({ type: 'array', items: { type: 'object' } });
    expect(s.properties!.people).toMatchObject({ type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, age: { type: 'number' } } } });
    expect(s.required).toEqual(['name']);
  });

  it('gives test input from the schema that matches it, and accepts a list of fields alone', () => {
    const s = formOutputSchema(SIGNUP);
    const sample = sampleFromSchema(s) as Record<string, unknown>;
    expect(sample).toMatchObject({ name: expect.any(String), teamSize: expect.any(Number), plan: 'pro', terms: true, goals: ['grow'] });
    expect(schemaIssues(s, sample)).toEqual([]);
    expect(formOutputSchema(SIGNUP.fields)).toEqual(s);
    expect(formOutputSchema({ fields: [] }).properties).toEqual({});
  });
});
