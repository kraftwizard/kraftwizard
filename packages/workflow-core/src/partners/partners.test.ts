import { describe, expect, it } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { builtInHandlers, FakePartner, partnerOptions, type FetchLike } from '../steps-external';
import type { WorkflowDefinition } from '../format/types';
import { describePartnerConformance, httpPartner, routedPartner, type PartnerAdapter } from './index';

/** A partner's own service behind the HTTP contract, keeping its data in a FakePartner per tenant. */
function partnerService(o: { token?: string; status?: number; body?: unknown } = {}) {
  const store = new FakePartner();
  const seen: Array<{ path: string; headers: Headers; body: Record<string, unknown> }> = [];
  const fetch: FetchLike = async (url, init) => {
    const path = new URL(url).pathname.replace(/^\/v1/, '');
    const headers = new Headers(init.headers);
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    seen.push({ path, headers, body });
    if (o.status) return Response.json(o.body ?? { error: 'nope' }, { status: o.status });
    if (o.token && headers.get('authorization') !== `Bearer ${o.token}`) return Response.json({ error: 'bad token' }, { status: 401 });
    if (o.body !== undefined) return Response.json(o.body);
    const common = { tenantId: headers.get('x-kw-tenant')!, idempotencyKey: headers.get('idempotency-key') ?? '' };
    const all = { ...body, ...common } as never;
    const answer =
      path === '/records' ? await store.createRecord(all) : path === '/rows' ? await store.appendRow(all) : path === '/tasks' ? await store.createTask(all) : path === '/lists' ? { items: await store.list(all) } : await store.poll(all);
    return Response.json(answer);
  };
  return { store, seen, fetch };
}

describePartnerConformance('FakePartner', () => {
  const p = new FakePartner();
  return { partner: p, change: (c) => void p.changes.push(c) };
}, { describe, it, expect });

describePartnerConformance('httpPartner', () => {
  const svc = partnerService({ token: 'tok' });
  return { partner: httpPartner({ baseUrl: 'https://connectors.example.com/v1', token: () => 'tok', fetch: svc.fetch }), change: (c) => void svc.store.changes.push(c) };
}, { describe, it, expect });

describe('httpPartner (CON-07)', () => {
  const input = { tenantId: 't1', connectionId: 'c1', object: 'deal', title: 'Acme', fields: {}, idempotencyKey: 'run_1:crm:1' };

  it('sends the tenant, the step’s key and the tenant’s token, never the key in the body', async () => {
    const svc = partnerService();
    await httpPartner({ baseUrl: 'https://connectors.example.com/v1/', token: async (t) => `tok-${t}`, fetch: svc.fetch }).createRecord(input);
    const [call] = svc.seen;
    expect(call.path).toBe('/records');
    expect(call.headers.get('authorization')).toBe('Bearer tok-t1');
    expect(call.headers.get('idempotency-key')).toBe('run_1:crm:1');
    expect(call.headers.get('x-kw-tenant')).toBe('t1');
    expect(call.body).toEqual({ connectionId: 'c1', object: 'deal', title: 'Acme', fields: {} });
  });

  it('retries 429 and 5xx, and fails on refusals and answers of the wrong shape', async () => {
    const make = (status: number, body?: unknown) => httpPartner({ baseUrl: 'https://connectors.example.com/v1', fetch: partnerService({ status, body }).fetch });
    await expect(make(503).createRecord(input)).rejects.toMatchObject({ name: 'RetryableError', code: 'partner.unavailable' });
    await expect(make(429).createRecord(input)).rejects.toMatchObject({ name: 'RetryableError' });
    await expect(make(401).createRecord(input)).rejects.toMatchObject({ name: 'FatalError', code: 'partner.auth' });
    await expect(make(422, { error: 'stage unknown' }).createRecord(input)).rejects.toMatchObject({ code: 'partner.422', message: expect.stringContaining('stage unknown') });
    const shapeless = httpPartner({ baseUrl: 'https://connectors.example.com/v1', fetch: partnerService({ body: { ok: true } }).fetch });
    await expect(shapeless.createRecord(input)).rejects.toMatchObject({ code: 'partner.response' });
  });

  it('reads an answer within the response limit (G-05)', async () => {
    const svc = partnerService({ body: { id: 'rec_1', pad: 'x'.repeat(5000) } });
    await expect(httpPartner({ baseUrl: 'https://connectors.example.com/v1', fetch: svc.fetch, maxResponseBytes: 1000 }).createRecord(input)).rejects.toMatchObject({ code: 'limit.response' });
  });

  it('refuses a private address, as every outbound call does (TRU-09)', async () => {
    const svc = partnerService();
    await expect(httpPartner({ baseUrl: 'http://169.254.169.254/v1', fetch: svc.fetch }).createRecord(input)).rejects.toThrow();
    expect(svc.seen).toEqual([]);
  });
});

describe('routedPartner (CON-07)', () => {
  const deal = (connection: string): WorkflowDefinition => ({
    id: 'wf_deal',
    schemaVersion: 1,
    name: 'Deal',
    nodes: [
      { id: 'start', type: 'trigger.manual', settings: { inputs: 'company' } },
      { id: 'crm', type: 'crm.create', settings: { connection, object: 'deal', title: '{{start.company}}' } },
    ],
    edges: [{ id: 'e1', from: 'start', to: 'crm' }],
  });

  async function run(partner: PartnerAdapter, def: WorkflowDefinition) {
    const credentials = fakeCredentials({ connections: { t1: [{ id: 'conn_crm', type: 'partner', auth: { kind: 'bearer', token: 'x' } }] } });
    const h = createTestRuntime({ handlers: builtInHandlers({ partner }), credentials });
    const r = await h.runtime.start(def, { company: 'Acme' }, { tenantId: 't1' });
    await h.settle();
    return (await h.runtime.get('t1', r.id))!;
  }

  it('sends each call to the partner holding the connection, so moving a tenant changes no workflow', async () => {
    const a = new FakePartner();
    const b = new FakePartner();
    const holder: Record<string, string> = { conn_crm: 'a' };
    const partner = routedPartner({ partners: { a, b }, partnerOf: (_tenant, connection) => holder[connection] });
    const def = deal('conn_crm');
    expect((await run(partner, def)).status).toBe('succeeded');
    holder.conn_crm = 'b';
    expect((await run(partner, def)).status).toBe('succeeded');
    expect(a.records.map((r) => r.title)).toEqual(['Acme']);
    expect(b.records.map((r) => r.title)).toEqual(['Acme']);
  });

  it('fails a step whose connection no partner holds, rather than guess', async () => {
    const partner = routedPartner({ partners: { a: new FakePartner() }, partnerOf: () => 'constructor' });
    const r = await run(partner, deal('conn_crm'));
    expect(r.status).toBe('failed');
    expect(r.steps.crm.attempts.at(-1)?.error?.code).toBe('partner.unknown');
  });
});

describe('the partner steps’ pickers', () => {
  it('answers each picker’s data source from the partner, stages by the step’s pipeline', async () => {
    const svc = partnerService({ token: 'tok' });
    const partner = httpPartner({ baseUrl: 'https://connectors.example.com/v1', token: () => 'tok', fetch: svc.fetch });
    const ask = (source: string, settings: Record<string, unknown> = {}, connection: string | null = 'c1') => partnerOptions(partner, { tenantId: 't1', source, settings, ...(connection ? { connection } : {}) });
    // Regression: PartnerAdapter had no way to list them, so the pickers offered nothing.
    expect((await ask('partner.crm.pipelines')).map((o) => o.value)).toEqual(['sales', 'partners']);
    expect((await ask('partner.crm.stages', { pipeline: 'partners' })).map((o) => o.label)).toEqual(['Intro', 'Signed']);
    expect(await ask('partner.sheets.files')).toEqual([{ value: 'sheet_leads', label: 'Leads' }]);
    expect((await ask('partner.sources')).map((o) => o.value)).toEqual(['deals', 'contacts']);
    expect(svc.seen.at(-1)).toMatchObject({ path: '/lists', body: { connectionId: 'c1', list: 'sources' } });
    expect(svc.seen.at(-1)!.headers.get('x-kw-tenant')).toBe('t1');
    // Nothing to ask yet: no pipeline for stages, no connection, another source.
    const asked = svc.seen.length;
    expect(await ask('partner.crm.stages')).toEqual([]);
    expect(await ask('partner.crm.pipelines', {}, null)).toEqual([]);
    expect(await ask('slack.channels')).toEqual([]);
    expect(svc.seen.length).toBe(asked);
  });

  it('routes a list to the partner holding the connection, and answers nothing for a partner that can’t list', async () => {
    const fake = new FakePartner();
    // A partner from before `list`.
    const older: PartnerAdapter = { createRecord: (i) => fake.createRecord(i), appendRow: (i) => fake.appendRow(i), createTask: (i) => fake.createTask(i), poll: (i) => fake.poll(i) };
    const routed = routedPartner({ partners: { a: fake, b: older }, partnerOf: (_t, c) => (c === 'ca' ? 'a' : 'b') });
    expect((await partnerOptions(routed, { tenantId: 't1', source: 'partner.crm.pipelines', connection: 'ca' })).length).toBe(2);
    expect(await partnerOptions(routed, { tenantId: 't1', source: 'partner.crm.pipelines', connection: 'cb' })).toEqual([]);
  });
});
