import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import { FatalError, OutputSchemaError } from './errors';
import { schemaIssues } from '../steps/schema-check';
import { RUNTIME_VERSION } from '../version';
import type { AuditEvent } from './types';
import type { WorkflowDefinition } from '../format/types';

const def: WorkflowDefinition = {
  id: 'wf_crm',
  schemaVersion: 1,
  version: 4,
  name: 'Sync',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: { inputs: 'email\nphone' } },
    { id: 'call', type: 'http.request', settings: { url: 'https://crm.example.com/leads', headers: 'Authorization: Bearer {{secrets.KEY}}' }, options: { retries: 0 } },
    { id: 'after', type: 'util.set', settings: { name: 'crmId', value: '{{call.body.id}}' } },
  ],
  edges: [
    { id: 'e1', from: 'start', to: 'call' },
    { id: 'e2', from: 'call', to: 'after' },
  ],
};

async function failedRun() {
  const audit: AuditEvent[] = [];
  const h = createTestRuntime({
    audit: (e) => void audit.push(e),
    // A made-up Stripe key, split so GitHub's secret scanning doesn't take it for a real one.
    credentials: { secret: async () => 'sk_' + 'live_supersecret', connection: async () => undefined },
    handlers: {
      'http.request': () => {
        throw new FatalError('The CRM said 500', { code: 'http.500' });
      },
    },
  });
  const r = await h.runtime.start(def, { email: 'ada@example.com', phone: '+44 7700 900123' }, { tenantId: 't1' });
  await h.settle();
  return { h, audit, run: (await h.runtime.get('t1', r.id))! };
}

describe('skip a failed step (INS-10)', () => {
  it('continues past the failed step with an output that fits its schema, and records who did it', async () => {
    const { h, audit, run } = await failedRun();
    expect(run.status).toBe('failed');
    await expect(h.runtime.skip('t1', run.id, { output: { status: 'two hundred' } })).rejects.toBeInstanceOf(OutputSchemaError);
    await expect(h.runtime.skip('t1', run.id, { output: { status: 200, headers: {}, body: { id: 'L-1' } }, port: 'nowhere' })).rejects.toThrow(/no output/);
    await h.runtime.skip('t1', run.id, { output: { status: 200, headers: {}, body: { id: 'L-1' } }, by: { type: 'user', id: 'u_ops' } });
    await h.settle();
    const done = (await h.runtime.get('t1', run.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.call).toMatchObject({ status: 'succeeded', manual: { by: 'u_ops' }, output: { body: { id: 'L-1' } } });
    expect(done.steps.call.attempts.length).toBe(1);
    expect(done.steps.after.output).toEqual({ name: 'crmId', value: 'L-1' });
    expect(audit.at(-1)).toMatchObject({ action: 'run.step_skipped', actor: { id: 'u_ops' }, data: { stepId: 'call', port: 'out' } });
    await expect(h.runtime.skip('t1', run.id, { output: {} })).rejects.toThrow(/Only a failed run/);
  });

  it('checks outputs against the JSON Schema subset the manifests use', () => {
    const schema = { type: 'object', required: ['a'], properties: { a: { type: 'integer' }, b: { type: 'array', items: { type: 'string', enum: ['x', 'y'] } } }, additionalProperties: false };
    expect(schemaIssues(schema, { a: 1, b: ['x'] })).toEqual([]);
    expect(schemaIssues(schema, { b: ['z'], c: 1 })).toEqual(['a: is required', 'b[0]: should be one of "x", "y"', 'c: isn’t part of this step’s output']);
    expect(schemaIssues(schema, 'nope')).toEqual(['output: should be object, not string']);
  });
});

describe('export a run (INS-09)', () => {
  it('holds the record, events, definition and runtime versions, with no secret and the sensitive paths masked', async () => {
    const { h, run } = await failedRun();
    expect(run.runtimeVersion).toBe(RUNTIME_VERSION);
    const out = await h.runtime.exportRun('t1', run.id, { sensitive: ['start.phone'] });
    const text = JSON.stringify(out);
    expect(out).toMatchObject({ schema: 'kw.run-export/1', runtime: { ran: RUNTIME_VERSION, exported: RUNTIME_VERSION }, run: { id: run.id, version: 4 }, definition: { id: 'wf_crm' } });
    expect(out.events.length).toBeGreaterThan(2);
    expect(text).not.toContain('sk_' + 'live_supersecret');
    expect(text).not.toContain('7700');
    expect((out.run.input as { email: string }).email).toBe('ada@example.com');
  });
});
