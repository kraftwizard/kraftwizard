import { describe, it, expect, afterEach } from 'vitest';
import { createFormStore } from './formStore';
import { computedValue, setExpressionEvaluator, type ExpressionEvaluator } from '../engine/computedEngine';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema } from '../types/schema';

/**
 * Pipes in form logic are an opt-in for the whole form
 * (`settings.expressionPipes`): with it off, `|` stays bitwise OR and the
 * evaluator is called exactly as before.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });

afterEach(() => setExpressionEvaluator(null));

/** An evaluator that answers with what it was asked to do. */
const recording = (): ExpressionEvaluator => (expression, context) => (context.pipes ? `piped ${expression}` : `plain ${expression}`);

const form = (settings: FormSchema['settings']): FormSchema => ({
  id: 'f',
  version: '1',
  settings,
  fields: [
    { id: 'e', name: 'email', type: 'text' },
    { id: 'd', name: 'domain', type: 'text', computed: { expression: 'email | domain', dependencies: ['email'] } },
  ],
});

describe('settings.expressionPipes', () => {
  it('asks the evaluator for pipes only when the form opts in', () => {
    setExpressionEvaluator(recording());
    expect(createFormStore(form({}), { registry }).getState().values.domain).toBe('plain email | domain');
    expect(createFormStore(form({ expressionPipes: true }), { registry }).getState().values.domain).toBe('piped email | domain');
  });

  it('leaves an evaluator that predates pipes called as it was', () => {
    const calls: Array<Record<string, unknown>> = [];
    setExpressionEvaluator((_, context) => {
      calls.push(context);
      return 1;
    });
    createFormStore(form({}), { registry });
    expect(calls.every((context) => !('pipes' in context))).toBe(true);
  });

  it('reaches computedValue on a server too', () => {
    setExpressionEvaluator(recording());
    const field = form({}).fields[1];
    expect(computedValue(field, { email: 'a@b.c' })).toBe('plain email | domain');
    expect(computedValue(field, { email: 'a@b.c' }, undefined, undefined, { pipes: true })).toBe('piped email | domain');
  });
});
