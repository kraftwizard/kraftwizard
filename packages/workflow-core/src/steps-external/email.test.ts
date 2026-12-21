/** Email headers (G-33): one address per template value, and no CR or LF in any header. */
import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '../testing';
import { builtInHandlers, type MailTransport } from './index';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';
const mail = (settings: Record<string, unknown>): WorkflowDefinition => ({
  id: 'wf_mail',
  schemaVersion: 1,
  name: 'Mail',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'mail', type: 'email.send', settings: { to: 'ops@x.io', subject: 'Hi', body: 'Hello', ...settings } },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'mail' }],
});

async function send(settings: Record<string, unknown>, input: Record<string, unknown>) {
  const transport = vi.fn<MailTransport['send']>(async () => ({ messageId: '<m1@x>' }));
  const h = createTestRuntime({ handlers: builtInHandlers({ mail: { send: transport } }) });
  const r = await h.runtime.start(mail(settings), input, { tenantId: T });
  await h.settle();
  const run = (await h.runtime.get(T, r.id))!;
  return { run, transport, message: transport.mock.calls[0]?.[0] };
}

describe('email headers (G-33)', () => {
  it('refuses a value that smuggles in extra recipients, and sends nothing', async () => {
    for (const field of ['to', 'cc', 'bcc']) {
      for (const smuggled of ['a@x.io, evil@x.io', 'a@x.io;evil@x.io', 'a@x.io\nevil@x.io', 'a@x.io\r\nBcc: evil@x.io', ['a@x.io', 'evil@x.io'], '"Doe, J" <a@x.io>']) {
        const { run, transport } = await send({ [field]: '{{start.email}}' }, { email: smuggled });
        expect(run.status, `${field} ${JSON.stringify(smuggled)}`).toBe('failed');
        expect(run.steps.mail.attempts.at(-1)?.error?.code).toBe('email.address');
        expect(transport).not.toHaveBeenCalled();
      }
    }
  });

  it('refuses a value that isn’t an address', async () => {
    for (const bad of ['not an address', 'a@x.io b@x.io', '<a@x.io>, <b@x.io>', 'Bob <a@x.io', 'a@x.io\u2028Bcc: evil@x.io']) {
      const { run, transport } = await send({ to: '{{start.email}}' }, { email: bad });
      expect(run.status, bad).toBe('failed');
      expect(transport).not.toHaveBeenCalled();
    }
  });

  it('still sends to several addresses the setting itself lists, one value each', async () => {
    const { run, message } = await send({ to: '{{start.a}}, b@x.io; {{start.c}}', cc: 'Ops <ops@x.io>', bcc: '{{start.a}}' }, { a: 'a@x.io', c: '  "Cee" <c@x.io>  ' });
    expect(run.status).toBe('succeeded');
    expect(message.to).toEqual(['a@x.io', 'b@x.io', '"Cee" <c@x.io>']);
    expect(message.cc).toEqual(['Ops <ops@x.io>']);
    expect(message.bcc).toEqual(['a@x.io']);
  });

  it('leaves out an optional recipient field whose value is empty', async () => {
    const { run, message } = await send({ cc: '{{start.cc}}' }, {});
    expect(run.status).toBe('succeeded');
    expect(message.cc).toEqual([]);
  });

  it('strips CR and LF from the subject and the sender’s name, so no header can be injected', async () => {
    const { message } = await send({ subject: 'Re: {{start.s}}', fromName: '{{start.n}}' }, { s: 'order\r\nBcc: evil@x.io', n: 'Shop\rX-Evil: 1\n' });
    expect(message.subject).toBe('Re: order Bcc: evil@x.io');
    expect(message.fromName).toBe('Shop X-Evil: 1');
    for (const v of [message.subject, message.fromName, ...message.to, ...message.cc]) expect(v).not.toMatch(/[\r\n\u2028\u2029]/);
  });

  it('refuses a reply-to that injects a header or lists a second address', async () => {
    for (const r of ['a@x.io\r\nBcc: evil@x.io', 'a@x.io, evil@x.io']) {
      const { run, transport } = await send({ replyTo: '{{start.r}}' }, { r });
      expect(run.steps.mail.attempts.at(-1)?.error?.code, r).toBe('email.address');
      expect(transport).not.toHaveBeenCalled();
    }
    const { message } = await send({ replyTo: '{{start.r}}' }, { r: 'Help <help@x.io>' });
    expect(message.replyTo).toBe('Help <help@x.io>');
  });

  it('refuses a written address with a line break inside it', async () => {
    const { run } = await send({ to: 'a@x.io\rBcc: evil@x.io' }, {});
    expect(run.steps.mail.attempts.at(-1)?.error?.code).toBe('email.address');
  });
});
