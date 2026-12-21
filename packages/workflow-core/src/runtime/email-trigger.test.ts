/** Email received (CAT-07): the host's inbound-mail service hands each message to the runtime, which starts the workflow listening at that address. */
import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import { memoryInboundLimiter } from './inbound';
import { createEmailHandler } from './email';
import { LimitError } from './errors';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';
const inbox = (settings: Record<string, unknown> = {}): WorkflowDefinition => ({
  id: 'wf_mail',
  schemaVersion: 1,
  name: 'Invoices by email',
  nodes: [
    { id: 'mail', type: 'trigger.email', settings: { address: 'invoices@in.example.com', ...settings } },
    { id: 'note', type: 'util.set', settings: { name: 'who', value: '{{mail.from}}: {{mail.subject}} ({{mail.attachments[0].name}})' } },
  ],
  edges: [{ id: 'e1', from: 'mail', to: 'note' }],
});
const MAIL = {
  tenantId: T,
  workflowId: 'wf_mail',
  messageId: '<m1@sender.example>',
  from: 'Ada <ada@sender.example>',
  to: ['Invoices <Invoices@In.Example.com>'],
  subject: 'Invoice 42',
  text: 'Attached.',
  attachments: [{ name: 'inv-42.pdf', size: 1200, contentType: 'application/pdf', ref: 'blob_1' }],
};

async function setup(def = inbox(), o: Parameters<typeof createTestRuntime>[0] = {}) {
  const h = createTestRuntime(o);
  await h.runtime.activate(def, { tenantId: T });
  return { ...h, receive: createEmailHandler({ runtime: h.runtime, storage: h.storage, now: () => h.clock.now() }) };
}

describe('email received (CAT-07)', () => {
  it('starts the active workflow for mail to its address, with the mail as the trigger’s output', async () => {
    const h = await setup();
    const r = await h.receive(MAIL);
    expect(r.status).toBe('started');
    await h.settle();
    const run = (await h.runtime.get(T, (r as { runId: string }).runId))!;
    expect(run.status).toBe('succeeded');
    expect(run.trigger.type).toBe('trigger.email');
    expect(run.input).toEqual({
      from: 'Ada <ada@sender.example>',
      to: ['Invoices <Invoices@In.Example.com>'],
      subject: 'Invoice 42',
      text: 'Attached.',
      attachments: [{ name: 'inv-42.pdf', size: 1200, contentType: 'application/pdf', ref: 'blob_1' }],
      receivedAt: new Date(h.clock.now()).toISOString(),
    });
    expect(run.steps.note.output).toEqual({ name: 'who', value: 'Ada <ada@sender.example>: Invoice 42 (inv-42.pdf)' });
  });

  it('starts one run for a repeated delivery of the same message', async () => {
    const h = await setup();
    const a = await h.receive(MAIL);
    const b = await h.receive(MAIL);
    expect(b).toEqual({ status: 'duplicate', runId: (a as { runId: string }).runId });
    expect((await h.runtime.usage(T)).production).toBe(1);
  });

  it('starts nothing for mail to another address, a subject without the words, or a workflow that isn’t active or isn’t an email trigger', async () => {
    const h = await setup(inbox({ subjectContains: 'invoice' }));
    expect(await h.receive({ ...MAIL, to: ['someone@in.example.com'] })).toEqual({ status: 'ignored', reason: 'address' });
    expect(await h.receive({ ...MAIL, subject: 'Hello' })).toEqual({ status: 'ignored', reason: 'subject' });
    // The words match whatever their case.
    expect((await h.receive({ ...MAIL, messageId: 'm2', subject: 'Your INVOICE' })).status).toBe('started');
    expect(await h.receive({ ...MAIL, workflowId: 'wf_other' })).toEqual({ status: 'ignored', reason: 'workflow' });
    expect(await h.receive({ ...MAIL, tenantId: 'tenant_b' })).toEqual({ status: 'ignored', reason: 'workflow' });
    await h.runtime.deactivate(T, 'wf_mail');
    expect(await h.receive({ ...MAIL, messageId: 'm3' })).toEqual({ status: 'ignored', reason: 'workflow' });
    expect((await h.runtime.usage(T)).production).toBe(1);

    const hook = await setup({ ...inbox(), nodes: [{ id: 'hook', type: 'trigger.webhook', settings: { path: '/in', auth: 'none' } }], edges: [] });
    expect(await hook.receive(MAIL)).toEqual({ status: 'ignored', reason: 'workflow' });
  });

  it('counts each mail against the tenant’s inbound limit, and refuses one over the payload cap', async () => {
    const h = await setup(inbox(), { inboundLimit: memoryInboundLimiter({ perMinute: 1 }) });
    expect((await h.receive(MAIL)).status).toBe('started');
    await expect(h.receive({ ...MAIL, messageId: 'm2' })).rejects.toMatchObject({ retryAfterSeconds: expect.any(Number) });

    const small = await setup(inbox(), { limits: { payloadBytes: 1000 } });
    await expect(small.receive({ ...MAIL, text: 'x'.repeat(2000) })).rejects.toBeInstanceOf(LimitError);
  });
});
