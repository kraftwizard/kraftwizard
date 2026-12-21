import { describe, it, expect, vi } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { builtInHandlers, isPrivateAddress, guardUrl, guardedFetch, FakePartner, pollRecordTrigger, type FetchLike, type MailTransport } from './index';
import { createWebhookHandler, signWebhook } from '../runtime/webhooks';
import type { Connection } from '../runtime/types';
import { validate } from '../format/validate';
import { migrate } from '../format/migrate';
import type { WorkflowDefinition, WorkflowNode } from '../format/types';

const T = 'tenant_a';
const flow = (step: Partial<WorkflowNode> & { id: string; type: string }, trigger: WorkflowNode = { id: 'start', type: 'trigger.manual', settings: {} }): WorkflowDefinition => ({
  id: 'wf_x',
  schemaVersion: 1,
  name: 'x',
  nodes: [trigger, { settings: {}, ...step } as WorkflowNode, { id: 'end', type: 'flow.end', settings: {} }],
  edges: [
    { id: 'e1', from: trigger.id, to: step.id },
    { id: 'e2', from: step.id, to: 'end' },
  ],
});

type Reply = { status?: number; body?: unknown; headers?: Record<string, string> };
function mockFetch(reply: Reply | ((url: string, init: RequestInit) => Reply)) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const r = typeof reply === 'function' ? reply(url, init) : reply;
    const body = typeof r.body === 'string' ? r.body : JSON.stringify(r.body ?? {});
    return new Response(r.status === 204 ? null : body, { status: r.status ?? 200, headers: { 'content-type': 'application/json', ...r.headers } });
  };
  return { fn, calls };
}

const conns: Record<string, Connection[]> = {
  [T]: [
    { id: 'conn_api', type: 'http', auth: { kind: 'bearer', token: 'tok_api_1234' } },
    { id: 'conn_slack', type: 'slack', auth: { kind: 'bearer', token: 'xoxb-secret-1234' } },
    { id: 'conn_ai', type: 'ai', auth: { kind: 'bearer', token: 'sk-ai-1234' }, data: { model: 'test-model', baseUrl: 'https://ai.example/v1' } },
    { id: 'conn_crm', type: 'partner', auth: { kind: 'bearer', token: 'p' } },
  ],
};

async function run(def: WorkflowDefinition, input: unknown, opts: Parameters<typeof builtInHandlers>[0] = {}) {
  const credentials = fakeCredentials({ connections: conns, secrets: { [T]: { KEY: 'secret-key-9999' } } });
  const h = createTestRuntime({ handlers: builtInHandlers(opts), credentials });
  const r = await h.runtime.start(def, input, { tenantId: T });
  await h.settle();
  return { run: (await h.runtime.get(T, r.id))!, credentials, h };
}

describe('the outbound request guard (TRU-09)', () => {
  it('knows private addresses', () => {
    for (const a of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '172.16.0.1', '192.168.1.1', '100.64.0.1', '0.0.0.0', '::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', '::ffff:10.0.0.1', '::ffff:7f00:1', '[::1]']) {
      expect(isPrivateAddress(a), a).toBe(true);
    }
    for (const a of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700:4700::1111', 'example.com']) expect(isPrivateAddress(a), a).toBe(false);
  });

  it('refuses private hosts, other schemes and credentials in URLs', async () => {
    for (const u of ['http://localhost/x', 'http://127.0.0.1:8080', 'http://[::1]/', 'file:///etc/passwd', 'https://user:pw@example.com', 'http://169.254.169.254/latest/meta-data', 'http://metadata.internal/']) {
      await expect(guardUrl(new URL(u)), u).rejects.toThrow();
    }
    await expect(guardUrl(new URL('https://api.example.com'))).resolves.toBeUndefined();
  });

  it('checks resolved addresses, and lets the host allow its own', async () => {
    const resolveHost = async () => ['10.0.0.5'];
    await expect(guardUrl(new URL('https://sneaky.example.com'), { resolveHost })).rejects.toThrow(/resolves to a private/);
    await expect(guardUrl(new URL('http://10.0.0.5'), { allowHost: (h) => h === '10.0.0.5' })).resolves.toBeUndefined();
  });

  it('refuses trailing dots, NAT64, 6to4, IPv4-compatible and site-local addresses, and wildcard-DNS names (G-04)', async () => {
    for (const a of ['::7f00:1', '64:ff9b::a9fe:a9fe', '64:ff9b::10.0.0.5', '64:ff9b:1::1', '2002:a9fe:a9fe::', '2001:0:4136:e378::1', 'fec0::1', 'feff::1']) expect(isPrivateAddress(a), a).toBe(true);
    const refused = [
      'http://localhost./',
      'http://localhost../',
      'http://metadata.google.internal./computeMetadata/v1/',
      'http://[::127.0.0.1]/',
      'http://[64:ff9b::a9fe:a9fe]/',
      'http://[2002:a9fe:a9fe::]/',
      'http://[fec0::1]/',
      'http://169.254.169.254.nip.io/',
      'http://10.0.0.1.sslip.io/',
      'http://127.0.0.1.xip.io/',
      'http://localtest.me/',
      'http://app.lvh.me/',
      'http://NIP.IO./',
    ];
    for (const u of refused) await expect(guardUrl(new URL(u)), u).rejects.toMatchObject({ code: 'http.private' });
    // Names that only end like one are fine.
    await expect(guardUrl(new URL('https://notnip.io/'))).resolves.toBeUndefined();
    await expect(guardUrl(new URL('https://api.example.com./'))).resolves.toBeUndefined();
  });
});

describe('http.request (CAT-08)', () => {
  it('JSON-encodes values so they can’t add fields (TRU-10)', async () => {
    const { fn, calls } = mockFetch({ body: { ok: true } });
    const d = flow({ id: 'call', type: 'http.request', settings: { method: 'POST', url: 'https://api.example.com/users/{{start.name}}?x=1', query: 'q={{start.name}}', headers: 'X-Name: {{start.name}}', body: '{"name": "{{start.name}}", "n": "{{start.n}}"}' } });
    const { run: r } = await run(d, { name: 'Jo", "admin": true, "x": "a/b?c', n: 5 }, { fetch: fn });
    expect(r.status).toBe('succeeded');
    const sent = JSON.parse(String(calls[0].init.body));
    expect(sent).toEqual({ name: 'Jo", "admin": true, "x": "a/b?c', n: 5 });
    expect(calls[0].url).toContain('/users/Jo%22%2C%20%22admin%22');
    expect(new URL(calls[0].url).searchParams.get('q')).toBe('Jo", "admin": true, "x": "a/b?c');
    expect(r.steps.call.output).toMatchObject({ status: 200, body: { ok: true } });
  });

  it('adds the connection’s auth and the idempotency key, and never keeps the token', async () => {
    const { fn, calls } = mockFetch({ body: {} });
    const d = flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com', auth: 'connection', connection: 'conn_api', sendIdempotencyKey: true } });
    const { run: r, h } = await run(d, {}, { fetch: fn });
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get('authorization')).toBe('Bearer tok_api_1234');
    expect(headers.get('idempotency-key')).toBe(`${r.id}:call`);
    expect(JSON.stringify([await h.storage.getRun(T, r.id), await h.runtime.events(T, r.id)])).not.toContain('tok_api_1234');
  });

  it('retries 429 and 5xx honouring Retry-After, but not other 4xx (RUN-11)', async () => {
    let n = 0;
    const { fn } = mockFetch(() => (++n < 2 ? { status: 429, headers: { 'retry-after': '30' } } : { status: 200, body: {} }));
    const { run: ok, h } = await run(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' } }), {}, { fetch: fn });
    expect(ok.status).toBe('succeeded');
    const retried = (await h.runtime.events(T, ok.id)).find((e) => e.type === 'step.failed');
    expect(retried?.data?.retryInMs).toBeGreaterThanOrEqual(30_000);
    const { fn: notFound, calls } = mockFetch({ status: 404 });
    const { run: bad } = await run(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' } }), {}, { fetch: notFound });
    expect(bad).toMatchObject({ status: 'failed', error: { code: 'http.404' } });
    expect(calls).toHaveLength(1);
  });

  it('fails a 200 that carries an error, when asked to check (CAT-08)', async () => {
    const slack = mockFetch({ body: { ok: false, error: 'channel_not_found' } });
    const call = (errorWhen: string, f: FetchLike) => run(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com', errorWhen } }), {}, { fetch: f });
    const { run: bad } = await call('ok = false', slack.fn);
    expect(bad).toMatchObject({ status: 'failed', error: { code: 'http.bodyError', message: expect.stringContaining('channel_not_found') } });
    expect(slack.calls).toHaveLength(1);
    // A field that is present and set, a value it must equal, nested paths.
    expect((await call('error', mockFetch({ body: { error: { message: 'Quota exceeded' } } }).fn)).run.error?.message).toContain('Quota exceeded');
    expect((await call('result.status != "success"', mockFetch({ body: { result: { status: 'pending' } } }).fn)).run.status).toBe('failed');
    expect((await call('result.status != "success"', mockFetch({ body: { result: { status: 'success' } } }).fn)).run.status).toBe('succeeded');
    expect((await call('error', mockFetch({ body: { error: null, data: 1 } }).fn)).run.status).toBe('succeeded');
    // Off by default: the same 200 succeeds.
    expect((await run(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' } }), {}, { fetch: slack.fn })).run.status).toBe('succeeded');
    // A check that can't be read is refused before anything runs.
    const issues = validate(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com', errorWhen: 'ok ==' } })).issues;
    expect(issues.map((i) => [i.code, i.field])).toContainEqual(['field.type', 'errorWhen']);
    expect(migrate(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com', errorWhen: 'error' } })).definition.requires).toEqual(['httpErrorChecks']);
  });

  it('flags the connection on 401 (TEN-04)', async () => {
    const { fn } = mockFetch({ status: 401 });
    const { run: r, credentials, h } = await run(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com', auth: 'connection', connection: 'conn_api' } }), {}, { fetch: fn });
    expect(r.status).toBe('failed');
    expect(credentials.reauth).toEqual([{ tenantId: T, connectionId: 'conn_api', reason: '401' }]);
    expect((await h.runtime.events(T, r.id)).map((e) => e.type)).toContain('connection.needsReauth');
  });

  it('refuses a redirect to a private address, and drops auth on a cross-host redirect', async () => {
    const { fn } = mockFetch((url) => (url.includes('api.example.com') ? { status: 302, headers: { location: 'http://127.0.0.1/admin' } } : { body: {} }));
    const { run: r } = await run(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' } }), {}, { fetch: fn });
    expect(r.error?.code).toBe('http.private');
    const { fn: fn2, calls } = mockFetch((url) => (url.includes('api.example.com') ? { status: 302, headers: { location: 'https://other.example.org/x' } } : { body: {} }));
    await run(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com', auth: 'connection', connection: 'conn_api' } }), {}, { fetch: fn2 });
    expect(new Headers(calls[1].init.headers).get('authorization')).toBeNull();
  });

  it('keeps only safe headers on a redirect to another origin, scheme or port (G-05)', async () => {
    const secrets = { authorization: 'Bearer T', 'x-api-key': 'SECRETKEY123', cookie: 's=1', 'idempotency-key': 'k', accept: 'application/json', 'accept-language': 'en', 'user-agent': 'kw', 'content-type': 'text/plain' };
    const hop = async (from: string, to: string, status = 302, method = 'GET') => {
      const { fn, calls } = mockFetch(() => (calls.length === 1 ? { status, headers: { location: to } } : { body: {} }));
      await guardedFetch(new URL(from), { method, headers: secrets, body: method === 'GET' ? undefined : 'x' }, { fetch: fn });
      return { headers: Object.fromEntries(new Headers(calls[1].init.headers)), init: calls[1].init };
    };
    const safe = { accept: 'application/json', 'accept-language': 'en', 'user-agent': 'kw' };
    expect((await hop('https://api.vendor.example/v1', 'https://evil.example/steal')).headers).toEqual(safe);
    expect((await hop('https://api.vendor.example/v1', 'http://api.vendor.example/v1')).headers).toEqual(safe);
    expect((await hop('https://api.vendor.example/v1', 'https://api.vendor.example:8443/v1')).headers).toEqual(safe);
    // A 307 keeps the body, so it keeps its type; a 303 drops both.
    const kept = await hop('https://api.vendor.example/v1', 'https://evil.example/steal', 307, 'POST');
    expect(kept.headers).toEqual({ ...safe, 'content-type': 'text/plain' });
    expect(kept.init.body).toBe('x');
    expect((await hop('https://api.vendor.example/v1', 'https://evil.example/steal', 303, 'POST')).headers).toEqual(safe);
    // The same origin keeps everything.
    expect((await hop('https://api.vendor.example/v1', '/v2')).headers).toMatchObject({ 'x-api-key': 'SECRETKEY123', cookie: 's=1' });
  });

  it('refuses a response over the size limit (RUN-37)', async () => {
    const { fn } = mockFetch({ body: 'x'.repeat(5000) });
    const { run: r } = await run(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' } }), {}, { fetch: fn, maxResponseBytes: 1000 });
    expect(r.error?.code).toBe('limit.response');
  });

  it('continues on errors when told to', async () => {
    const { fn } = mockFetch({ status: 500, body: { e: 1 } });
    const { run: r } = await run(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com', allowErrors: true } }), {}, { fetch: fn });
    expect(r.steps.call.output).toMatchObject({ status: 500 });
  });
});

describe('email, Slack and AI', () => {
  it('escapes values in the HTML version of an email (TRU-10)', async () => {
    const send = vi.fn<MailTransport['send']>(async () => ({ messageId: '<m1@x>' }));
    const d = flow({ id: 'mail', type: 'email.send', settings: { to: '{{start.email}}, b@x.io', subject: 'Hi\nthere', body: 'Hello {{start.name}}\n\nBye' } });
    const { run: r } = await run(d, { email: 'a@x.io', name: '<script>alert(1)</script>' }, { mail: { send } });
    const msg = send.mock.calls[0][0];
    expect(msg.to).toEqual(['a@x.io', 'b@x.io']);
    expect(msg.subject).toBe('Hi there');
    expect(msg.html).toBe('Hello &lt;script&gt;alert(1)&lt;/script&gt;<br>&nbsp;<br>Bye');
    expect(msg.text).toBe('Hello <script>alert(1)</script>\n\nBye');
    expect(msg.idempotencyKey).toBe(`${r.id}:mail`);
    expect(r.steps.mail.output).toMatchObject({ messageId: '<m1@x>' });
  });

  it('posts to Slack, and flags a revoked token', async () => {
    const { fn, calls } = mockFetch({ body: { ok: true, channel: 'C1', ts: '1.2' } });
    const { run: ok } = await run(flow({ id: 'post', type: 'slack.message', settings: { connection: 'conn_slack', channel: '#sales', message: 'Hi {{start.n}}' } }), { n: 3 }, { fetch: fn });
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({ channel: '#sales', text: 'Hi 3' });
    expect(ok.steps.post.output).toMatchObject({ ok: true, ts: '1.2' });
    const { fn: revoked } = mockFetch({ body: { ok: false, error: 'token_revoked' } });
    const { run: bad, credentials } = await run(flow({ id: 'post', type: 'slack.message', settings: { connection: 'conn_slack', channel: '#sales', message: 'x' } }), {}, { fetch: revoked });
    expect(bad.error?.code).toBe('slack.auth');
    expect(credentials.reauth[0].connectionId).toBe('conn_slack');
  });

  it('checks the model’s answer against what the step expects (AI-03)', async () => {
    const answer = (content: unknown) => mockFetch({ body: { choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }], usage: { total_tokens: 42 } } });
    const classify = (s: Record<string, unknown>) => flow({ id: 'ai', type: 'ai.classify', settings: { connection: 'conn_ai', input: 'x', instructions: 'y', ...s } });
    const good = answer({ value: 'Hot', reasoning: 'r' });
    const { run: r } = await run(classify({ output: 'label', labels: 'Hot, Cold' }), {}, { fetch: good.fn });
    expect(r.steps.ai.output).toEqual({ value: 'Hot', reasoning: 'r', tokens: 42 });
    expect(good.calls[0].url).toBe('https://ai.example/v1/chat/completions');
    const { run: offList } = await run(classify({ output: 'label', labels: 'Hot, Cold' }), {}, { fetch: answer({ value: 'Lukewarm' }).fn });
    expect(offList.error?.code).toBe('ai.check');
    const { run: notJson } = await run(classify({ output: 'score' }), {}, { fetch: answer('sure!').fn });
    expect(notJson.error?.code).toBe('ai.format');
    const extract = flow({ id: 'ai', type: 'ai.extract', settings: { connection: 'conn_ai', input: 'x', fields: 'amount: number\nurgent: yes/no\nwhen: date\nwho' } });
    const { run: ex } = await run(extract, {}, { fetch: answer({ amount: '12.5', urgent: 'yes', when: '2026-01-02', who: 3, extra: 'ignored' }).fn });
    expect(ex.steps.ai.output).toEqual({ fields: { amount: 12.5, urgent: null, when: '2026-01-02', who: '3' }, tokens: 42 });
  });

  it('reads Slack’s and the model’s answers within the response limit (G-05)', async () => {
    const pad = 'x'.repeat(5000);
    const slack = mockFetch({ body: { ok: true, channel: 'C1', ts: '1.2', pad } });
    const { run: s } = await run(flow({ id: 'post', type: 'slack.message', settings: { connection: 'conn_slack', channel: '#sales', message: 'x' } }), {}, { fetch: slack.fn, maxResponseBytes: 1000 });
    expect(s.error?.code).toBe('limit.response');
    const ai = mockFetch({ body: { choices: [{ message: { content: JSON.stringify({ summary: pad }) } }] } });
    const { run: a } = await run(flow({ id: 'ai', type: 'ai.summarize', settings: { connection: 'conn_ai', input: 'x' } }), {}, { fetch: ai.fn, maxResponseBytes: 1000 });
    expect(a.error?.code).toBe('limit.response');
  });
});

describe('the connector partner (CON-06)', () => {
  it('creates records, rows and tasks once per step, even when retried', async () => {
    const partner = new FakePartner();
    const d: WorkflowDefinition = {
      id: 'wf_p',
      schemaVersion: 1,
      name: 'p',
      nodes: [
        { id: 'start', type: 'trigger.manual', settings: {} },
        { id: 'deal', type: 'crm.create', settings: { connection: 'conn_crm', title: '{{start.company}}', fields: 'size: {{start.size}}' } },
        { id: 'row', type: 'sheets.append', settings: { connection: 'conn_crm', spreadsheet: 'Leads', row: '{{start.company}}, {{deal.id}}' } },
        { id: 'task', type: 'task.create', settings: { connection: 'conn_crm', title: 'Call {{start.company}}', due: '2' } },
      ],
      edges: [
        { id: 'e1', from: 'start', to: 'deal' },
        { id: 'e2', from: 'deal', to: 'row' },
        { id: 'e3', from: 'row', to: 'task' },
      ],
    };
    const { run: r, h } = await run(d, { company: 'Northwind', size: 40 }, { partner });
    expect(r.status).toBe('succeeded');
    expect(partner.records[0]).toMatchObject({ title: 'Northwind', size: '40' });
    expect(partner.rows['Leads!Sheet1']).toEqual([['Northwind', 'rec_1']]);
    expect(r.steps.task.output).toMatchObject({ id: 'task_1', due: new Date(h.clock.now() + 2 * 86_400_000).toISOString().slice(0, 10) });
    await partner.createRecord({ tenantId: T, connectionId: 'c', object: 'deal', title: 'again', fields: {}, idempotencyKey: `${r.id}:deal` });
    expect(partner.records).toHaveLength(1);
  });

  it('starts one run per changed record, however often it polls (CAT-06)', async () => {
    const partner = new FakePartner();
    const h = createTestRuntime();
    const d = flow({ id: 'v', type: 'util.set', settings: { name: 'id', value: '{{changed.record.id}}' } }, { id: 'changed', type: 'trigger.record', settings: { connection: 'conn_crm', source: 'deals', event: 'updated' } });
    partner.changes.push({ source: 'deals', event: 'updated', key: 'deal_1@v2', record: { id: 'deal_1' } });
    const first = await pollRecordTrigger(h.runtime, partner, { tenantId: T, definition: d });
    const again = await pollRecordTrigger(h.runtime, partner, { tenantId: T, definition: d });
    const replay = await pollRecordTrigger(h.runtime, partner, { tenantId: T, definition: d, cursor: '0' });
    expect(first.started).toHaveLength(1);
    expect(again.started).toHaveLength(0);
    expect(replay.started).toHaveLength(0);
    expect(await h.runtime.usage(T)).toMatchObject({ production: 1, test: 0 });
  });
});

describe('webhooks (RUN-22, RUN-23)', () => {
  const SECRET = 'whsec_' + btoa('a-very-secret-key-123');
  const hook = (auth = 'hmac'): WorkflowDefinition => flow({ id: 'v', type: 'util.set', settings: { name: 'x', value: '{{hook.body.email}}' } }, { id: 'hook', type: 'trigger.webhook', settings: { path: '/in', auth, method: 'POST' } });
  async function setup(auth = 'hmac', secrets: Record<string, string> = { 'webhook:wf_x': SECRET }) {
    const credentials = fakeCredentials({ secrets: { [T]: secrets } });
    const h = createTestRuntime({ credentials });
    await h.runtime.activate(hook(auth), { tenantId: T });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
    return { h, handle };
  }
  const signed = async (h: ReturnType<typeof createTestRuntime>, body: string, o: { id?: string; secret?: string; ts?: number } = {}) => {
    const ts = o.ts ?? Math.floor(h.clock.now() / 1000);
    const id = o.id ?? 'msg_1';
    return { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': await signWebhook(o.secret ?? SECRET, id, ts, body) };
  };

  it('starts a run for a signed request, once per delivery', async () => {
    const { h, handle } = await setup();
    const body = '{"email":"jo@x.io"}';
    const res = await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers: await signed(h, body), body });
    expect(res.status).toBe(202);
    const again = await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers: await signed(h, body), body });
    expect(again).toEqual({ status: 200, body: { runId: res.body.runId, duplicate: true } });
    await h.settle();
    const r = (await h.runtime.get(T, res.body.runId!))!;
    expect(r.steps.v.output).toEqual({ name: 'x', value: 'jo@x.io' });
    expect(JSON.stringify(r.input)).not.toContain('webhook-signature');
  });

  it('refuses bad signatures, tampered bodies and old timestamps, and starts nothing', async () => {
    const { h, handle } = await setup();
    const body = '{"email":"jo@x.io"}';
    const headers = await signed(h, body);
    expect((await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers, body: '{"email":"evil@x.io"}' })).status).toBe(401);
    expect((await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers: await signed(h, body, { secret: 'whsec_' + btoa('wrong') }), body })).status).toBe(401);
    const old = await signed(h, body, { ts: Math.floor(h.clock.now() / 1000) - 400, id: 'msg_2' });
    expect((await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers: old, body })).status).toBe(401);
    expect(await h.runtime.usage(T)).toMatchObject({ production: 0, test: 0 });
  });

  it('accepts the previous secret during rotation', async () => {
    const { h, handle } = await setup('hmac', { 'webhook:wf_x': SECRET, 'webhook:wf_x:previous': 'old-plain-secret' });
    const body = '{}';
    expect((await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers: await signed(h, body, { secret: 'old-plain-secret' }), body })).status).toBe(202);
  });

  it('supports a header token, and checks method, activation and size', async () => {
    const { handle } = await setup('token', { 'webhook:wf_x': 'tok_123456' });
    expect((await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers: { 'x-webhook-token': 'tok_123456' }, body: '' })).status).toBe(202);
    expect((await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers: { 'x-webhook-token': 'nope' }, body: '' })).status).toBe(401);
    expect((await handle({ tenantId: T, workflowId: 'wf_x', method: 'GET', headers: { 'x-webhook-token': 'tok_123456' }, body: '' })).status).toBe(405);
    expect((await handle({ tenantId: T, workflowId: 'wf_none', method: 'POST', headers: {}, body: '' })).status).toBe(404);
    expect((await handle({ tenantId: 'tenant_b', workflowId: 'wf_x', method: 'POST', headers: { 'x-webhook-token': 'tok_123456' }, body: '' })).status).toBe(404);
    expect((await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers: { 'x-webhook-token': 'tok_123456' }, body: 'x'.repeat(1_100_000) })).status).toBe(413);
  });
});

describe('per-tenant limits and timeouts (RUN-17, RUN-33, RUN-37)', () => {
  it('times an HTTP request out by its own timeout setting, not the 60-second step default', async () => {
    // Regression, found writing the Postgres guide: the step's timeout setting was never read.
    const hang: FetchLike = (_url, init) => new Promise((_res, reject) => init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    const h = createTestRuntime({ handlers: builtInHandlers({ fetch: hang }) });
    const started = Date.now();
    const r = await h.runtime.start(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com', timeout: 1 }, options: { retries: 0 } }), {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.error?.code).toBe('step.timeout');
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it('caps an HTTP response by the tenant’s limit when the host sets none', async () => {
    const { fn } = mockFetch({ body: 'x'.repeat(5000) });
    const h = createTestRuntime({ handlers: builtInHandlers({ fetch: fn }), limits: (tenantId) => (tenantId === T ? { httpResponseBytes: 1000 } : {}) });
    const r = await h.runtime.start(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' } }), {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.error?.code).toBe('limit.response');
    const other = await h.runtime.start(flow({ id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' } }), {}, { tenantId: 'tenant_b' });
    await h.settle();
    expect((await h.runtime.get('tenant_b', other.id))!.status).toBe('succeeded');
  });

  it('caps how many steps of one workflow run at once (RUN-33)', async () => {
    // Regression: the queue supported a per-workflow cap, but the runtime never set one.
    const h = createTestRuntime({ workflowConcurrency: (_t, workflowId) => (workflowId === 'wf_x' ? 1 : undefined) });
    for (let i = 0; i < 3; i++) await h.runtime.start(flow({ id: 'v', type: 'util.set', settings: { name: 'a', value: '1' } }), {}, { tenantId: T });
    const leased = await h.queue.dequeue({ limit: 10, leaseMs: 60_000 });
    expect(leased).toHaveLength(1);
    expect(leased[0].workflowCap).toBe(1);
  });

  it('takes the webhook timestamp tolerance per tenant', async () => {
    const SECRET = 'whsec_' + btoa('a-very-secret-key-123');
    const credentials = fakeCredentials({ secrets: { [T]: { 'webhook:wf_x': SECRET } } });
    const h = createTestRuntime({ credentials });
    await h.runtime.activate(flow({ id: 'v', type: 'util.set', settings: { name: 'x', value: '1' } }, { id: 'hook', type: 'trigger.webhook', settings: { path: '/in', auth: 'hmac', method: 'POST' } }), { tenantId: T });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock, toleranceSeconds: () => 600 });
    const ts = Math.floor(h.clock.now() / 1000) - 400;
    const body = '{}';
    const headers = { 'webhook-id': 'm1', 'webhook-timestamp': String(ts), 'webhook-signature': await signWebhook(SECRET, 'm1', ts, body) };
    expect((await handle({ tenantId: T, workflowId: 'wf_x', method: 'POST', headers, body })).status).toBe(202);
  });
});
