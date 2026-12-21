/**
 * Data stays with the host and nothing phones home (TEN-12, TRU-08): with
 * every network path in Node watched, a run through webhooks, branches,
 * waits, an approval, an app event, email and HTTP steps, schedules, health
 * and a tenant export calls nothing but what its own steps call.
 */
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { builtInHandlers } from '../steps-external';
import { createWebhookHandler } from './webhooks';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';

afterEach(() => vi.restoreAllMocks());

describe('network isolation (TEN-12, TRU-08)', () => {
  it('calls nothing but the steps’ own fetch and mail transport', async () => {
    const blocked = (what: string) =>
      vi.fn(() => {
        throw new Error(`The runtime reached the network: ${what}`);
      });
    const watched = [
      vi.spyOn(globalThis, 'fetch').mockImplementation(blocked('fetch') as never),
      vi.spyOn(net.Socket.prototype, 'connect').mockImplementation(blocked('net.Socket.connect') as never),
      vi.spyOn(tls, 'connect').mockImplementation(blocked('tls.connect') as never),
      vi.spyOn(http, 'request').mockImplementation(blocked('http.request') as never),
      vi.spyOn(https, 'request').mockImplementation(blocked('https.request') as never),
      vi.spyOn(dns, 'lookup').mockImplementation(blocked('dns.lookup') as never),
      vi.spyOn(dns.promises, 'lookup').mockImplementation(blocked('dns.promises.lookup') as never),
      vi.spyOn(dns.promises, 'resolve4').mockImplementation(blocked('dns.promises.resolve4') as never),
      vi.spyOn(dns.promises, 'resolve6').mockImplementation(blocked('dns.promises.resolve6') as never),
    ];

    const stepFetch = vi.fn(async () => new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } }));
    const sent: string[] = [];
    const credentials = fakeCredentials({ secrets: { [T]: { 'webhook:wf_all': 'tok_123456' } } });
    const h = createTestRuntime({
      credentials,
      handlers: builtInHandlers({
        fetch: stepFetch,
        resolveHost: async () => ['93.184.216.34'],
        mail: { send: async (m) => (sent.push(String(m.to)), { messageId: 'm1' }) },
      }),
    });
    const def: WorkflowDefinition = {
      id: 'wf_all',
      schemaVersion: 1,
      name: 'Everything',
      nodes: [
        { id: 'hook', type: 'trigger.webhook', settings: { path: '/in', auth: 'token', method: 'POST' } },
        { id: 'if', type: 'logic.if', settings: { conditions: [{ left: '{{hook.body.plan}}', op: 'eq', right: 'pro' }] } },
        { id: 'tier', type: 'util.set', settings: { name: 'tier', value: 'gold' } },
        { id: 'pause', type: 'logic.delay', settings: { amount: 1, unit: 'days' } },
        { id: 'ok', type: 'approval.request', settings: { approver: 'boss@acme.example', message: 'OK?', timeout: 48 } },
        { id: 'paid', type: 'logic.waitForEvent', settings: { event: 'invoice.paid', matchKey: 'id', matchValue: '{{hook.body.invoice}}', timeout: 2, unit: 'days' } },
        { id: 'mail', type: 'email.send', settings: { to: '{{hook.body.email}}', subject: 'Hi', body: 'Welcome, {{vars.tier}}' } },
        { id: 'call', type: 'http.request', settings: { method: 'POST', url: 'https://api.acme.example/leads', body: '{"email":"{{hook.body.email}}"}' } },
      ],
      edges: [
        { id: 'e1', from: 'hook', to: 'if' },
        { id: 'e2', from: 'if', to: 'tier', port: 'true' },
        { id: 'e3', from: 'tier', to: 'pause' },
        { id: 'e4', from: 'pause', to: 'ok' },
        { id: 'e5', from: 'ok', to: 'paid', port: 'approved' },
        { id: 'e6', from: 'paid', to: 'mail', port: 'received' },
        { id: 'e7', from: 'mail', to: 'call' },
      ],
    };
    await h.runtime.activate(def, { tenantId: T });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
    const res = await handle({ tenantId: T, workflowId: 'wf_all', method: 'POST', headers: { 'content-type': 'application/json', 'x-webhook-token': 'tok_123456' }, body: '{"plan":"pro","email":"ada@acme.example","invoice":"INV-1"}' });
    expect(res.status).toBe(202);
    await h.settle(2 * 86_400_000);
    await h.runtime.resumeWait(h.tokenFor('ok'), { decision: 'approved' });
    await h.runtime.drain();
    await h.runtime.emit('invoice.paid', { id: 'INV-1' }, { tenantId: T });
    await h.settle();
    await h.runtime.runSchedules();
    await h.runtime.health();
    await h.runtime.exportTenant(T);

    const run = (await h.runtime.get(T, res.body.runId!))!;
    expect(run.status).toBe('succeeded');
    expect(sent).toEqual(['ada@acme.example']);
    expect(stepFetch).toHaveBeenCalledTimes(1);
    expect(String((stepFetch.mock.calls[0] as unknown[])[0])).toBe('https://api.acme.example/leads');
    for (const spy of watched) expect(spy).not.toHaveBeenCalled();
  });
});
