/**
 * Form-aware variables (MAP-06): with the host's `formSchema`, a form
 * trigger's variables, autocomplete and test input come from the form's own
 * fields and their types.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { createStepRegistry, type RunRecord } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../types';
import { leadRouting } from '../../test/fixtures';
import { completions, formTestInput, previewData, variables, type CompletionContext } from './data';

const CONTACT = {
  id: 'contact',
  version: '1',
  fields: [
    { id: 'f1', name: 'name', type: 'text', props: { label: 'Name' } },
    { id: 'f2', name: 'company', type: 'text', props: { label: 'Company' } },
    { id: 'f3', name: 'teamSize', type: 'number', props: { label: 'Team size' } },
    { id: 'f4', name: 'newsletter', type: 'checkbox', props: { label: 'Newsletter' } },
    { id: 'f5', name: 'plan', type: 'select', props: { label: 'Plan', options: [{ label: 'Pro', value: 'pro' }] } },
  ],
};
const formSchema = (id: string) => (id === 'contact' ? CONTACT : undefined);
const registry = createStepRegistry();
const t: CompletionContext['t'] = (key, _v, fallback) => fallback ?? key;

const context = (o: { formSchema?: typeof formSchema; testInput?: unknown } = {}): CompletionContext => {
  const definition = leadRouting();
  const data = previewData({ definition, registry, record: null, pins: {}, testInput: o.testInput ?? null, formSchema: o.formSchema });
  return { definition, registry, nodeId: 'email', data, secrets: [], formSchema: o.formSchema, t };
};
const formVars = (c: CompletionContext) => Object.fromEntries(variables(c).filter((v) => v.group === 'form').map((v) => [v.insert, v.type]));

afterEach(cleanup);

describe('form-aware variables (MAP-06)', () => {
  it('lists the form’s fields with their types in the picker and in autocomplete', () => {
    expect(formVars(context({ formSchema }))).toEqual({ 'form.name': 'text', 'form.company': 'text', 'form.teamSize': 'number', 'form.newsletter': 'yesno', 'form.plan': 'text' });
    expect(completions(context({ formSchema }), 'form.team', 'var').map((c) => c.insert)).toEqual(['form.teamSize']);
    // Without the host's schema the trigger's output is untyped: no fields at all.
    expect(formVars(context())).toEqual({});
  });

  it('keeps every field listed when the test input leaves some out, and survives a host callback that throws', () => {
    expect(Object.keys(formVars(context({ formSchema, testInput: { name: 'Ada' } })))).toEqual(['form.name', 'form.company', 'form.teamSize', 'form.newsletter', 'form.plan']);
    const throwing = () => {
      throw new Error('forms are down');
    };
    expect(formVars(context({ formSchema: throwing }))).toEqual({});
  });

  it('generates the test input of a test run from the form', async () => {
    expect(formTestInput(leadRouting(), registry, formSchema)).toMatchObject({ name: expect.any(String), teamSize: 1, newsletter: true, plan: 'pro' });
    expect(formTestInput(leadRouting(), registry, () => undefined)).toBeUndefined();

    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={leadRouting()} formSchema={formSchema} />);
    let record: RunRecord | null = null;
    await act(async () => {
      record = await ref.current!.testRun('dry');
    });
    expect((record as RunRecord | null)!.input).toEqual(formTestInput(leadRouting(), registry, formSchema));
  });
});
