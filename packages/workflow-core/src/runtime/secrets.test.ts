/**
 * G-16: a value worked out from a secret isn't the secret's text, so
 * redaction (TEN-07) can't find it. `validate()` refuses every use of
 * `secrets.*` but the whole `{{secrets.NAME}}` passed on as text.
 */
import { describe, expect, it } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { InvalidDefinitionError } from './errors';
import { validate } from '../format/validate';
import { createStepRegistry } from '../steps/registry';
import { CODE_STEP } from '../steps/code';
import type { WorkflowDefinition, WorkflowNode } from '../format/types';

const T = 'tenant_a';
// A made-up Stripe key, split so GitHub's secret scanning doesn't take it for a real one.
const SECRET = 'sk_' + 'live_51HxyzABCDEFGHIJKLMNOP';

const wf = (step: WorkflowNode): WorkflowDefinition => ({
  id: 'wf_secret',
  schemaVersion: 1,
  name: 'Secret',
  nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }, step],
  edges: [{ id: 'e1', from: 'start', to: step.id }],
});
const set = (value: string): WorkflowNode => ({ id: 's', type: 'util.set', settings: { name: 'v', value } });
const codes = (d: WorkflowDefinition) => validate(d, { registry: createStepRegistry([CODE_STEP]) }).issues.map((i) => i.code);

describe('values worked out from a secret (G-16)', () => {
  it.each([
    ['a function', '{{ substring(secrets.stripe, 1) }}'],
    ['nested functions', '{{ join(split(secrets.stripe, ""), " ") }}'],
    ['a pipe', '{{ secrets.stripe | upper }}'],
    ['a pipe argument', '{{ vars.x | default: secrets.stripe }}'],
    ['an operator', '{{ secrets.stripe + "x" }}'],
    ['a comparison', '{{ secrets.stripe == "x" ? "yes" : "no" }}'],
    ['a property of the secret', '{{ secrets.stripe.length }}'],
    ['an index into the secret', '{{ secrets.stripe[0] }}'],
    ['every secret at once', '{{ secrets }}'],
    ['a computed name', '{{ secrets["stripe"] }}'],
    ['a list', '{{ [secrets.stripe] }}'],
  ])('refuses %s on a secret', (_, value) => {
    expect(codes(wf(set(value)))).toContain('secret.use');
  });

  it('refuses a secret compared in a condition, converted to a number, handed to code or to another run', () => {
    // The run it starts doesn't know the value is a secret, so it would save it as it is.
    expect(codes(wf({ id: 'c', type: 'flow.subworkflow', settings: { workflow: 'wf_child', input: 'key: {{secrets.stripe}}' } }))).toContain('secret.use');
    expect(codes(wf({ id: 'c', type: 'logic.if', settings: { logic: 'all', conditions: [{ left: '{{secrets.stripe}}', op: 'startsWith', right: 'sk_' }] } }))).toContain('secret.use');
    expect(codes(wf({ id: 'c', type: 'logic.switch', settings: { value: '{{secrets.stripe}}', cases: 'a' } }))).toContain('secret.use');
    expect(codes(wf({ id: 'c', type: 'logic.delay', settings: { amount: '{{secrets.stripe}}', unit: 'minutes' } }))).toContain('secret.use');
    expect(codes(wf({ id: 'c', type: 'code.run', settings: { input: '{ "key": "{{secrets.stripe}}" }', code: 'return input.key.slice(1);' } }))).toContain('secret.use');
  });

  it('allows a whole secret passed on as text', () => {
    const http = (headers: string): WorkflowNode => ({ id: 'h', type: 'http.request', settings: { method: 'GET', url: 'https://x.example', headers } });
    for (const d of [wf(http('Authorization: Bearer {{secrets.stripe}}')), wf(http('A: {{ secrets.stripe }}\nB: {{secrets.other}}')), wf(set('{{secrets.stripe}}')), wf(set('{{vars.secrets}} {{ vars.x | upper }}'))]) {
      expect(validate(d).issues.filter((i) => i.level === 'error')).toEqual([]);
    }
  });

  it('says where and how', () => {
    const issue = validate(wf(set('{{ substring(secrets.stripe, 1) }}'))).issues.find((i) => i.code === 'secret.use');
    expect(issue).toMatchObject({ level: 'error', nodeId: 's', field: 'value', path: '/nodes/1/settings/value' });
    expect(issue?.message).toContain('{{secrets.stripe}}');
  });

  it('never runs a workflow that works a value out of a secret, so no part of it is saved', async () => {
    const h = createTestRuntime({ credentials: fakeCredentials({ secrets: { [T]: { stripe: SECRET } } }) });
    const d: WorkflowDefinition = {
      ...wf(set('{{ substring(secrets.stripe, 1) }}')),
      nodes: [
        { id: 'start', type: 'trigger.manual', settings: {} },
        set('{{ substring(secrets.stripe, 1) }}'),
        { id: 'c', type: 'util.set', settings: { name: 'chars', value: '{{ join(split(secrets.stripe, ""), " ") }}' } },
      ],
      edges: [
        { id: 'e1', from: 'start', to: 's' },
        { id: 'e2', from: 's', to: 'c' },
      ],
    };
    let runId: string | undefined;
    try {
      runId = (await h.runtime.start(d, {}, { tenantId: T })).id;
      await h.settle();
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidDefinitionError);
    }
    const saved = runId ? JSON.stringify([await h.storage.getRun(T, runId), await h.runtime.events(T, runId)]) : '';
    expect(saved).not.toContain(SECRET.slice(1));
    expect(saved).not.toContain(SECRET.split('').join(' '));
    expect(runId).toBeUndefined();
  });
});
