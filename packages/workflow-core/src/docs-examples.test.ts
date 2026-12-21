/**
 * The examples in docs/*.md, run end to end (DEV-01, DEV-07, DEV-12, DEV-13).
 *
 * Each `describe` below mirrors a section of a guide; the code is the guide's
 * code with package imports swapped for source paths and the outside service
 * (Orbit, the mail server) replaced by an in-memory fake. Change a guide and
 * the matching block together. Workflow JSON is read from the guides and from
 * templates/ directly, so it can't drift.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  createRuntime,
  createStepRegistry,
  FatalError,
  MemoryQueue,
  MemoryStorage,
  migrate,
  RetryableError,
  validate,
  workflowSchema,
  type Connection,
  type CredentialsAdapter,
  type StepHandler,
  type StepManifest,
  type ValidationIssue,
  type WorkflowDefinition,
} from './index';
import { applyAuth, builtInHandlers, escapeHtml, FakePartner, guardedFetch, guardUrl, retryAfterMs, type HttpOptions, type MailMessage, type MailTransport } from './steps-external';
import { createTestRuntime, fakeCredentials } from './testing';

const PKG = join(import.meta.dirname, '..');
/** The ```json blocks of a guide, parsed, in order. */
const jsonBlocks = (doc: string): unknown[] => [...readFileSync(join(PKG, 'docs', doc), 'utf8').matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));

/** A mail transport that keeps what it sends. */
function memoryMail(): MailTransport & { sent: MailMessage[] } {
  const sent: MailMessage[] = [];
  return {
    sent,
    async send(message) {
      sent.push(message);
      return { messageId: `local-${message.idempotencyKey}` };
    },
  };
}

/* ------------------------------ quick-start.md ------------------------------ */

describe('quick-start.md (DEV-01)', () => {
  const welcome = jsonBlocks('quick-start.md')[0] as WorkflowDefinition;
  const submission = { name: 'Ada Lovelace', email: 'ada@example.com', company: 'Acme Labs', teamSize: 120 };

  it('the first workflow validates clean', () => {
    expect(validate(welcome)).toEqual({ ok: true, issues: [] });
  });

  it('a typo is reported with a stable code', () => {
    const broken = JSON.parse(JSON.stringify(welcome).replace('{{form.teamSize}}', '{{from.teamSize}}'));
    const { ok, issues } = validate(broken);
    expect(ok).toBe(false);
    expect(issues.map((i) => [i.code, i.nodeId, i.field])).toEqual([['ref.unknown', 'big', 'conditions']]);
  });

  it('runs on the memory adapters with drain()', async () => {
    const mail = memoryMail();
    const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue(), handlers: builtInHandlers({ mail }) });
    const run = await runtime.start(welcome, submission, { tenantId: 'acme', idempotencyKey: 'submission-1' });
    await runtime.drain();
    const done = await runtime.get('acme', run.id);
    expect(done?.status).toBe('succeeded');
    expect(Object.keys(done?.steps ?? {})).toEqual(['form', 'big', 'tellSales', 'welcome']);
    expect(mail.sent.map((m) => [m.to, m.subject])).toEqual([
      [['sales@example.com'], 'Large sign-up: Acme Labs'],
      [['ada@example.com'], 'Welcome, Ada'],
    ]);
    // The same idempotency key returns the first run.
    expect((await runtime.start(welcome, submission, { tenantId: 'acme', idempotencyKey: 'submission-1' })).id).toBe(run.id);
  });

  it('the createTestRuntime test from the guide passes', async () => {
    const mail = memoryMail();
    const h = createTestRuntime({ handlers: builtInHandlers({ mail }) });
    const run = await h.runtime.start(welcome, { name: 'Grace Hopper', email: 'grace@example.com', company: 'Navy', teamSize: 12 }, { tenantId: 't1' });
    await h.settle();
    const done = await h.runtime.get('t1', run.id);
    expect(done?.status).toBe('succeeded');
    expect(done?.steps.tellSales.status).toBe('skipped');
    expect(mail.sent.map((m) => m.to[0])).toEqual(['grace@example.com']);
  });
});

/* ------------------------------ custom-steps.md ------------------------------ */

// "A step: manifest and handler"
const createTicket: StepManifest = {
  type: 'orbit.createTicket',
  version: 1,
  label: 'Create ticket',
  group: 'Actions',
  icon: 'ticket',
  description: 'Creates a ticket in Orbit.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    { id: 'connection', name: 'connection', type: 'connection', connection: 'http', props: { label: 'Orbit account', required: true } },
    { id: 'title', name: 'title', type: 'text', props: { label: 'Title', required: true } },
    { id: 'priority', name: 'priority', type: 'select', props: { label: 'Priority', options: ['low', 'normal', 'urgent'] }, defaultValue: 'normal' },
    { id: 'description', name: 'description', type: 'textarea', props: { label: 'Description' } },
  ],
  output: {
    type: 'object',
    properties: { id: { type: 'string' }, url: { type: 'string', format: 'uri' } },
    required: ['id', 'url'],
  },
};

function createTicketHandler(options: HttpOptions = {}): StepHandler {
  return async (ctx) => {
    const conn = await ctx.connection(String(ctx.settings.connection));
    const url = new URL('/v1/tickets', String(conn.data?.apiBase ?? 'https://api.orbit.example'));
    const headers = new Headers({ 'content-type': 'application/json', 'idempotency-key': ctx.idempotencyKey });
    applyAuth(conn, url, headers);
    // Orbit takes HTML: each inserted value is escaped, so a form answer can't add markup.
    const html = ctx.render(String(ctx.raw.description ?? ''), (v) => escapeHtml(v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)));
    const res = await guardedFetch(url, { method: 'POST', headers, signal: ctx.signal, body: JSON.stringify({ title: ctx.settings.title, priority: ctx.settings.priority, html }) }, options);
    if (res.status === 401) {
      await ctx.needsReauth(conn.id, 'Orbit answered 401');
      throw new FatalError('Orbit refused the connection — reconnect it', { code: 'orbit.auth' });
    }
    if (res.status === 429 || res.status >= 500) {
      throw new RetryableError(`Orbit answered ${res.status}`, { code: `orbit.${res.status}`, retryAfterMs: retryAfterMs(res.headers.get('retry-after')) });
    }
    if (!res.ok) throw new FatalError(`Orbit answered ${res.status}`, { code: `orbit.${res.status}` });
    const ticket = (await res.json()) as { id: string; url: string };
    return { output: { id: ticket.id, url: ticket.url } };
  };
}

// "Waits"
const waitForClose: StepManifest = {
  type: 'orbit.waitForClose',
  version: 1,
  label: 'Wait for ticket to close',
  group: 'Logic',
  icon: 'clock',
  description: 'Waits until Orbit says the ticket is closed, or gives up.',
  wait: 'event',
  ports: [
    { id: 'closed', label: 'Closed' },
    { id: 'timeout', label: 'Gave up' },
  ],
  settings: [
    { id: 'ticket', name: 'ticket', type: 'text', props: { label: 'Ticket ID', required: true } },
    { id: 'days', name: 'days', type: 'number', props: { label: 'Give up after (days)', min: 1, max: 30 }, defaultValue: 7 },
  ],
  output: { type: 'object', properties: { closed: { type: 'boolean' }, closedBy: { type: ['string', 'null'] } } },
};

const waitForCloseHandler: StepHandler = (ctx) => {
  if (ctx.resumed) {
    // A test run doesn't wait: it resumes at once, with the outcome the tester chose.
    const closed = ctx.resumed.by === 'event' || (ctx.mode === 'test' && ctx.outcome !== 'timeout');
    const event = ctx.resumed.payload as { payload?: { closedBy?: string } } | undefined;
    return { output: { closed, closedBy: event?.payload?.closedBy ?? null }, port: closed ? 'closed' : 'timeout' };
  }
  return {
    wait: {
      kind: 'event',
      event: { type: 'orbit.ticketClosed', matchKey: 'ticketId', matchValue: String(ctx.settings.ticket) },
      deadline: new Date(ctx.now().getTime() + Number(ctx.settings.days) * 86_400_000),
      timeoutPort: 'timeout',
    },
  };
};

// "Custom triggers"
const ticketCreated: StepManifest = {
  type: 'orbit.ticketCreated',
  version: 1,
  label: 'Ticket created',
  group: 'Triggers',
  icon: 'ticket',
  trigger: true,
  event: 'orbit.ticketCreated',
  description: 'Starts a run when a ticket is created in Orbit.',
  ports: [{ id: 'out', label: '' }],
  settings: [{ id: 'queue', name: 'queue', type: 'select', source: 'orbit.queues', props: { label: 'Queue' } }],
  output: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, queue: { type: 'string' } } },
};

// "The credentials adapter"
interface ConnectionRow {
  connection: Connection;
  refreshToken?: string;
}
interface OAuthClient {
  refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }>;
}
class AppCredentials implements CredentialsAdapter {
  /** `${tenantId}/${name}` → value. Use your own tables, encrypted at rest. */
  readonly secrets = new Map<string, string>();
  /** `${tenantId}/${connectionId}` → row. */
  readonly connections = new Map<string, ConnectionRow>();
  readonly flagged: string[] = [];

  constructor(private readonly oauth: OAuthClient) {}

  async secret(tenantId: string, name: string) {
    return this.secrets.get(`${tenantId}/${name}`);
  }

  async connection(tenantId: string, connectionId: string) {
    return this.connections.get(`${tenantId}/${connectionId}`)?.connection;
  }

  async refresh(tenantId: string, connectionId: string) {
    const row = this.connections.get(`${tenantId}/${connectionId}`);
    if (!row?.refreshToken) throw new FatalError(`Connection ${connectionId} can’t be refreshed`, { code: 'connection.refresh' });
    const t = await this.oauth.refresh(row.refreshToken);
    // Providers rotate refresh tokens: save the new one before using the access token.
    row.refreshToken = t.refreshToken;
    row.connection = { ...row.connection, auth: { kind: 'oauth2', accessToken: t.accessToken, expiresAt: new Date(Date.now() + t.expiresIn * 1000).toISOString() }, status: 'ok' };
    return row.connection;
  }

  async needsReauth(tenantId: string, connectionId: string, reason: string) {
    const row = this.connections.get(`${tenantId}/${connectionId}`);
    if (row) row.connection = { ...row.connection, status: 'needs_reauth' };
    this.flagged.push(`${tenantId}/${connectionId}: ${reason}`); // tell the person: a banner, an email
  }
}

/** A fake Orbit API behind the HttpOptions `fetch` hook. */
function fakeOrbit(answers: Array<{ status: number; body?: unknown; headers?: Record<string, string> }> = []) {
  const calls: Array<{ url: string; headers: Headers; body: Record<string, unknown> }> = [];
  let n = 0;
  const fetch = async (url: string, init: RequestInit) => {
    calls.push({ url, headers: new Headers(init.headers), body: JSON.parse(String(init.body)) });
    const a = answers[Math.min(n++, answers.length - 1)] ?? { status: 201 };
    const body = a.body ?? { id: `T-${calls.length}`, url: `https://orbit.example/t/T-${calls.length}` };
    return new Response(JSON.stringify(body), { status: a.status, headers: { 'content-type': 'application/json', ...a.headers } });
  };
  return { fetch, calls };
}

// The workflow the guide tests with.
const support: WorkflowDefinition = {
  id: 'wf_support',
  schemaVersion: 1,
  version: 1,
  name: 'Support request → Orbit ticket',
  nodes: [
    { id: 'form', type: 'trigger.form', settings: { form: 'support' } },
    { id: 'ticket', type: 'orbit.createTicket', settings: { connection: 'conn_orbit', title: 'Support: {{form.subject}}', priority: 'urgent', description: '<p>From {{form.email}}</p><p>{{form.message}}</p>' } },
    { id: 'wait', type: 'orbit.waitForClose', settings: { ticket: '{{ticket.id}}', days: 7 } },
    { id: 'thanks', type: 'flow.end', settings: { status: 'succeeded', message: 'Closed by {{wait.closedBy}}' } },
    { id: 'gaveUp', type: 'flow.end', settings: { status: 'failed', message: 'Ticket {{ticket.id}} is still open' } },
  ],
  edges: [
    { id: 'e1', from: 'form', to: 'ticket' },
    { id: 'e2', from: 'ticket', to: 'wait' },
    { id: 'e3', from: 'wait', to: 'thanks', port: 'closed' },
    { id: 'e4', from: 'wait', to: 'gaveUp', port: 'timeout' },
  ],
};
const orbitConnection: Connection = { id: 'conn_orbit', type: 'http', auth: { kind: 'bearer', token: 'orbit_live_token_123' }, data: { apiBase: 'https://api.orbit.example' } };
const input = { email: 'ada@example.com', subject: 'Login loop', message: '<script>alert(1)</script>' };

function orbitRuntime(o: { orbit?: ReturnType<typeof fakeOrbit>; credentials?: CredentialsAdapter } = {}) {
  const orbit = o.orbit ?? fakeOrbit();
  const credentials = o.credentials ?? fakeCredentials({ connections: { acme: [orbitConnection] } });
  const h = createTestRuntime({
    registry: createStepRegistry([createTicket, waitForClose, ticketCreated]),
    handlers: { 'orbit.createTicket': createTicketHandler({ fetch: orbit.fetch }), 'orbit.waitForClose': waitForCloseHandler },
    credentials,
  });
  return { ...h, orbit, credentials };
}

describe('custom-steps.md (DEV-07)', () => {
  it('the workflow validates against the registry with the custom steps', () => {
    expect(validate(support, { registry: createStepRegistry([createTicket, waitForClose, ticketCreated]) }).issues).toEqual([]);
    // Without them, the editor and runtime would refuse it.
    expect(validate(support).issues.map((i) => i.code)).toContain('step.unknown');
  });

  it('creates a ticket, waits for the close event, and finishes', async () => {
    const h = orbitRuntime();
    const run = await h.runtime.start(support, input, { tenantId: 'acme' });
    await h.runtime.drain();
    expect((await h.runtime.get('acme', run.id))?.status).toBe('waiting');
    const call = h.orbit.calls[0];
    expect(call.url).toBe('https://api.orbit.example/v1/tickets');
    expect(call.headers.get('authorization')).toBe('Bearer orbit_live_token_123');
    expect(call.headers.get('idempotency-key')).toBe(`${run.id}:ticket`);
    expect(call.body).toEqual({ title: 'Support: Login loop', priority: 'urgent', html: '<p>From ada@example.com</p><p>&lt;script&gt;alert(1)&lt;/script&gt;</p>' });

    // Your app tells the runtime when Orbit closes the ticket.
    const { resumed } = await h.runtime.emit('orbit.ticketClosed', { ticketId: 'T-1', closedBy: 'sam' }, { tenantId: 'acme' });
    expect(resumed).toEqual([run.id]);
    await h.runtime.drain();
    const done = await h.runtime.get('acme', run.id);
    expect(done?.status).toBe('succeeded');
    expect(done?.steps.wait.output).toEqual({ closed: true, closedBy: 'sam' });
    expect(done?.steps.thanks.output).toEqual({ status: 'succeeded', message: 'Closed by sam' });
  });

  it('gives up after the deadline', async () => {
    const h = orbitRuntime();
    const run = await h.runtime.start(support, input, { tenantId: 'acme' });
    await h.settle(); // moves the fake clock past the 7-day deadline
    const done = await h.runtime.get('acme', run.id);
    expect(done?.status).toBe('failed');
    expect(done?.error).toEqual({ nodeId: 'gaveUp', code: 'run.ended', message: 'Ticket T-1 is still open' });
  });

  it('retries a 503, honouring Retry-After, with the same idempotency key', async () => {
    const h = orbitRuntime({ orbit: fakeOrbit([{ status: 503, headers: { 'retry-after': '20' } }, { status: 201 }]) });
    const run = await h.runtime.start(support, input, { tenantId: 'acme' });
    await h.runtime.drain();
    const failed = (await h.runtime.events('acme', run.id)).find((e) => e.type === 'step.failed');
    expect(failed?.data).toMatchObject({ error: { code: 'orbit.503' }, willRetry: true, retryInMs: 20_000 });
    await h.settle(30_000);
    const done = await h.runtime.get('acme', run.id);
    expect(done?.steps.ticket.attempts).toHaveLength(2);
    expect(done?.steps.ticket.status).toBe('succeeded');
    expect(new Set(h.orbit.calls.map((c) => c.headers.get('idempotency-key'))).size).toBe(1);
  });

  it('fails at once on a 400, and flags the connection on a 401', async () => {
    const bad = orbitRuntime({ orbit: fakeOrbit([{ status: 400 }]) });
    const r1 = await bad.runtime.start(support, input, { tenantId: 'acme' });
    await bad.settle();
    expect((await bad.runtime.get('acme', r1.id))?.error).toMatchObject({ nodeId: 'ticket', code: 'orbit.400' });
    expect(bad.orbit.calls).toHaveLength(1);

    const creds = fakeCredentials({ connections: { acme: [orbitConnection] } });
    const denied = orbitRuntime({ orbit: fakeOrbit([{ status: 401 }]), credentials: creds });
    const r2 = await denied.runtime.start(support, input, { tenantId: 'acme' });
    await denied.settle();
    expect((await denied.runtime.get('acme', r2.id))?.error?.code).toBe('orbit.auth');
    expect(creds.reauth).toEqual([{ tenantId: 'acme', connectionId: 'conn_orbit', reason: 'Orbit answered 401' }]);
    expect((await denied.runtime.events('acme', r2.id)).map((e) => e.type)).toContain('connection.needsReauth');
  });

  it('refuses a private API base through the outbound request guard', async () => {
    await expect(guardUrl(new URL('http://169.254.169.254/latest/meta-data'))).rejects.toMatchObject({ code: 'http.private' });
    const creds = fakeCredentials({ connections: { acme: [{ ...orbitConnection, data: { apiBase: 'http://10.0.0.5' } }] } });
    const h = orbitRuntime({ credentials: creds });
    const run = await h.runtime.start(support, input, { tenantId: 'acme' });
    await h.settle();
    expect((await h.runtime.get('acme', run.id))?.error).toMatchObject({ nodeId: 'ticket', code: 'http.private' });
    expect(h.orbit.calls).toHaveLength(0);
  });

  it('dry-runs with sample output and calls nothing', async () => {
    const h = orbitRuntime();
    const sampled = createTestRuntime({
      registry: createStepRegistry([createTicket, waitForClose, ticketCreated]),
      handlers: { 'orbit.createTicket': createTicketHandler({ fetch: h.orbit.fetch }), 'orbit.waitForClose': waitForCloseHandler },
      samples: { 'orbit.createTicket': () => ({ id: 'T-123', url: 'https://orbit.example/t/T-123' }) },
    });
    const dry = await sampled.runtime.test(support, input, { tenantId: 'acme' });
    expect(dry.status).toBe('succeeded');
    expect(dry.steps.ticket.output).toEqual({ id: 'T-123', url: 'https://orbit.example/t/T-123' });
    expect(dry.steps.wait.port).toBe('closed');
    // Without a sample, one is built from the manifest's output schema.
    const fromSchema = await h.runtime.test(support, input, { tenantId: 'acme', outcomes: { wait: 'timeout' } });
    expect(fromSchema.steps.ticket.output).toEqual({ id: 'sample_01', url: 'https://example.com/sample' });
    expect(fromSchema.status).toBe('failed');
    expect(fromSchema.steps.wait.port).toBe('timeout');
    expect(h.orbit.calls).toHaveLength(0);
  });

  it('starts a run from a custom trigger', async () => {
    const h = orbitRuntime();
    const escalate: WorkflowDefinition = {
      id: 'wf_escalate',
      schemaVersion: 1,
      name: 'Escalate urgent tickets',
      nodes: [
        { id: 'created', type: 'orbit.ticketCreated', settings: { queue: 'vip' } },
        { id: 'urgent', type: 'logic.filter', settings: { logic: 'all', conditions: [{ left: '{{created.title}}', op: 'contains', right: 'URGENT' }] } },
        { id: 'note', type: 'util.set', settings: { name: 'escalated', value: '{{created.id}}' } },
      ],
      edges: [
        { id: 'e1', from: 'created', to: 'urgent' },
        { id: 'e2', from: 'urgent', to: 'note' },
      ],
    };
    await h.runtime.activate(escalate, { tenantId: 'acme' });
    const ticket = { id: 'T-9', title: 'URGENT: checkout down', queue: 'vip' };
    const { started } = await h.runtime.emit('orbit.ticketCreated', ticket, { tenantId: 'acme', idempotencyKey: ticket.id });
    expect(started).toHaveLength(1);
    await h.settle();
    expect((await h.runtime.get('acme', started[0].id))?.steps.note.output).toEqual({ name: 'escalated', value: 'T-9' });
  });

  it('registers an event with its payload schema, and emit() refuses one that doesn’t fit', async () => {
    const registry = createStepRegistry().registerEvent({
      type: 'deal.won',
      label: 'Deal won',
      payload: { type: 'object', properties: { dealId: { type: 'string' }, amount: { type: 'number' } }, required: ['dealId'] },
    });
    expect(registry.events().map((e) => e.label)).toEqual(['Deal won']);
    const h = createTestRuntime({ registry });
    await expect(h.runtime.emit('deal.won', { amount: 'lots' }, { tenantId: 'acme' })).rejects.toMatchObject({ code: 'input.invalid' });
  });

  it('starts active workflows from an app event', async () => {
    const h = createTestRuntime();
    const dealWon: WorkflowDefinition = {
      id: 'wf_deal_won',
      schemaVersion: 1,
      name: 'Deal won',
      nodes: [
        { id: 'won', type: 'trigger.event', settings: { event: 'deal.won' } },
        { id: 'big', type: 'logic.filter', settings: { logic: 'all', conditions: [{ left: '{{won.payload.amount}}', op: 'gte', right: '10000' }] } },
      ],
      edges: [{ id: 'e1', from: 'won', to: 'big' }],
    };
    await h.runtime.activate(dealWon, { tenantId: 'acme' });
    const { started } = await h.runtime.emit('deal.won', { dealId: 'D-1', amount: 24000 }, { tenantId: 'acme', idempotencyKey: 'D-1' });
    expect(started).toHaveLength(1);
    expect((await h.runtime.emit('deal.won', { dealId: 'D-1', amount: 24000 }, { tenantId: 'acme', idempotencyKey: 'D-1' })).started[0].id).toBe(started[0].id);
    await h.settle();
    expect((await h.runtime.get('acme', started[0].id))?.status).toBe('succeeded');
  });

  it('refreshes an expired OAuth token once, through the credentials adapter', async () => {
    let refreshes = 0;
    const credentials = new AppCredentials({
      async refresh(refreshToken) {
        refreshes++;
        return { accessToken: `access_after_${refreshToken}`, refreshToken: `${refreshToken}_rotated`, expiresIn: 3600 };
      },
    });
    credentials.connections.set('acme/conn_orbit', {
      connection: { id: 'conn_orbit', type: 'http', auth: { kind: 'oauth2', accessToken: 'stale_access', expiresAt: '2020-01-01T00:00:00.000Z' }, data: { apiBase: 'https://api.orbit.example' } },
      refreshToken: 'r1',
    });
    const h = orbitRuntime({ credentials });
    const run = await h.runtime.start(support, input, { tenantId: 'acme' });
    await h.runtime.drain();
    expect((await h.runtime.get('acme', run.id))?.status).toBe('waiting');
    expect(refreshes).toBe(1);
    expect(h.orbit.calls[0].headers.get('authorization')).toBe('Bearer access_after_r1');
    expect(credentials.connections.get('acme/conn_orbit')?.refreshToken).toBe('r1_rotated');
  });

  it('runs the partner steps through FakePartner', async () => {
    const partner = new FakePartner();
    const h = createTestRuntime({ handlers: builtInHandlers({ partner }) });
    const wonDeal: WorkflowDefinition = {
      id: 'wf_new_deal',
      schemaVersion: 1,
      name: 'New deal',
      nodes: [
        { id: 'form', type: 'trigger.form', settings: { form: 'contact-sales' } },
        { id: 'deal', type: 'crm.create', settings: { connection: 'conn_crm', object: 'deal', title: '{{form.company}}', fields: 'source: website' } },
      ],
      edges: [{ id: 'e1', from: 'form', to: 'deal' }],
    };
    const run = await h.runtime.start(wonDeal, { company: 'Acme Labs' }, { tenantId: 'acme' });
    await h.settle();
    expect((await h.runtime.get('acme', run.id))?.steps.deal.output).toMatchObject({ id: 'rec_1', url: 'https://crm.example/rec_1' });
    expect(partner.records).toEqual([{ id: 'rec_1', object: 'deal', title: 'Acme Labs', stage: undefined, pipeline: undefined, owner: undefined, source: 'website' }]);
  });
});

/* ------------------------------- migrations.md ------------------------------- */

describe('migrations.md (DEV-13)', () => {
  // Version 2 of a step that stored an amount in euros as text, now whole cents.
  const createInvoiceV2: StepManifest = {
    type: 'billing.createInvoice',
    version: 2,
    label: 'Create invoice',
    group: 'Actions',
    icon: 'receipt',
    description: 'Creates a draft invoice in Billing.',
    ports: [{ id: 'out', label: '' }],
    external: true,
    settings: [
      { id: 'customer', name: 'customer', type: 'text', props: { label: 'Customer ID', required: true } },
      { id: 'amountCents', name: 'amountCents', type: 'number', props: { label: 'Amount (cents)', required: true, min: 1 } },
    ],
    output: { type: 'object', properties: { invoiceId: { type: 'string' } } },
    migrate(settings, fromVersion) {
      let s = { ...settings };
      if (fromVersion < 2) {
        const { amount, ...rest } = s;
        s = { ...rest, amountCents: typeof amount === 'string' && amount.includes('{{') ? amount : Math.round(Number(amount) * 100) };
      }
      return s;
    },
  };
  const registry = createStepRegistry([createInvoiceV2]);
  const saved = {
    id: 'wf_bill',
    schemaVersion: 1,
    name: 'Bill',
    nodes: [
      { id: 'form', type: 'trigger.form', settings: { form: 'order' } },
      { id: 'invoice', type: 'billing.createInvoice', settings: { customer: '{{form.customer}}', amount: '12.50', note: 'kept' } },
    ],
    edges: [{ id: 'e1', from: 'form', to: 'invoice' }],
  };

  it('upgrades the step’s settings on load, once', () => {
    const { definition, changes, fromVersion } = migrate(saved, registry);
    expect(fromVersion).toBe(1);
    expect(definition.nodes[1]).toMatchObject({ typeVersion: 2, settings: { customer: '{{form.customer}}', amountCents: 1250, note: 'kept' } });
    expect(changes).toEqual(['invoice: settings updated for version 2 of “Create invoice”']);
    expect(migrate(definition, registry).changes).toEqual([]);
    expect(validate(saved, { registry }).issues).toEqual([]);
  });

  it('refuses settings written for a newer step version', () => {
    const newer = { ...saved, nodes: [saved.nodes[0], { ...saved.nodes[1], typeVersion: 3 }] };
    expect(validate(newer, { registry }).issues.map((i) => i.code)).toContain('step.version');
  });

  it('migrates every format-0 fixture and reports what changed', () => {
    for (const file of readdirSync(join(PKG, 'spec/fixtures/format-0'))) {
      const { definition, fromVersion, changes } = migrate(JSON.parse(readFileSync(join(PKG, 'spec/fixtures/format-0', file), 'utf8')));
      expect(fromVersion).toBe(0);
      expect(definition.schemaVersion).toBe(1);
      expect(changes[0]).toBe('Updated to format version 1');
    }
  });
});

/* -------------------------------- templates/ -------------------------------- */

describe('templates (DEV-12)', () => {
  const files = readdirSync(join(PKG, 'templates')).filter((f) => f.endsWith('.json'));
  const load = (f: string) => JSON.parse(readFileSync(join(PKG, 'templates', f), 'utf8')) as WorkflowDefinition & { meta: { template: { category: string; input: unknown } } };

  it('has six to eight templates, each listed in docs/templates.md', () => {
    expect(files.length).toBeGreaterThanOrEqual(6);
    expect(files.length).toBeLessThanOrEqual(8);
    const doc = readFileSync(join(PKG, 'docs/templates.md'), 'utf8');
    for (const f of files) expect(doc).toContain(`templates/${f}`);
  });

  it.each(files)('%s is current-format, validates clean and dry-runs', async (f) => {
    const def = load(f);
    expect(def.schemaVersion).toBe(1);
    expect(migrate(def).changes).toEqual([]);
    expect(validate(def)).toEqual({ ok: true, issues: [] });
    const h = createTestRuntime();
    const run = await h.runtime.test(def, def.meta.template.input, { tenantId: 'templates' });
    expect(run.status).toBe('succeeded');
    expect(run.error).toBeUndefined();
  });
});

/* -------------------------------- email.md -------------------------------- */

describe('email.md (CAT-09)', () => {
  const welcome: WorkflowDefinition = {
    id: 'wf_welcome',
    schemaVersion: 1,
    name: 'Welcome',
    nodes: [
      { id: 'form', type: 'trigger.manual', settings: { inputs: 'name\nemail' } },
      { id: 'hi', type: 'email.send', settings: { to: '{{form.email}}', cc: 'team@acme.example', subject: 'Welcome, {{form.name}}', body: 'Hi {{form.name}},\nthanks.' } },
    ],
    edges: [{ id: 'e1', from: 'form', to: 'hi' }],
  };
  const input = { name: 'Ada <b>', email: 'ada@example.com' };

  // "SMTP, with Nodemailer", with Nodemailer's transport replaced by one that records and can refuse.
  type SendMail = (o: Record<string, unknown>) => Promise<{ messageId: string; accepted: string[]; rejected: string[] }>;
  const smtpTransport = (smtp: { sendMail: SendMail }): MailTransport => ({
    async send(m) {
      try {
        const info = await smtp.sendMail({
          from: { name: m.fromName || 'Acme', address: 'workflows@acme.example' },
          to: m.to,
          cc: m.cc,
          bcc: m.bcc,
          replyTo: m.replyTo,
          subject: m.subject,
          text: m.text,
          html: m.html,
          messageId: `<${m.idempotencyKey.replace(/[^\w.-]/g, '.')}@acme.example>`,
        });
        return { messageId: info.messageId, accepted: info.accepted.map(String), rejected: info.rejected.map(String) };
      } catch (e) {
        const code = (e as { responseCode?: number }).responseCode ?? 0;
        if (code >= 500) throw new FatalError(`The mail server refused the message: ${(e as Error).message}`, { code: 'email.refused' });
        throw new RetryableError(`Couldn’t send the message: ${(e as Error).message}`, { code: 'email.unavailable' });
      }
    },
  });

  // "An HTTP provider, such as Resend", with fetch passed in.
  const resendTransport = (fetch: (url: string, init: RequestInit) => Promise<Response>): MailTransport => ({
    async send(m) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: 'Bearer re_test', 'content-type': 'application/json', 'idempotency-key': m.idempotencyKey },
        body: JSON.stringify({ from: `${m.fromName || 'Acme'} <workflows@acme.example>`, to: m.to, cc: m.cc, bcc: m.bcc, reply_to: m.replyTo, subject: m.subject, text: m.text, html: m.html }),
      });
      if (res.status === 429 || res.status >= 500) throw new RetryableError(`The mail provider answered ${res.status}`, { code: `email.${res.status}` });
      if (!res.ok) throw new FatalError(`The mail provider refused the message: ${await res.text()}`, { code: `email.${res.status}` });
      const { id } = (await res.json()) as { id: string };
      return { messageId: id, accepted: [...m.to, ...m.cc] };
    },
  });

  it('sends through SMTP with a stable Message-ID, retrying a 4xx and failing on a 5xx', async () => {
    const sent: Array<Record<string, unknown>> = [];
    let replies = [421, 0];
    const smtp = {
      sendMail: (async (o) => {
        const code = replies.shift() ?? 0;
        if (code) throw Object.assign(new Error(`${code} try later`), { responseCode: code });
        sent.push(o);
        return { messageId: String(o.messageId), accepted: o.to as string[], rejected: [] };
      }) as SendMail,
    };
    const h = createTestRuntime({ handlers: builtInHandlers({ mail: smtpTransport(smtp) }) });
    const r = await h.runtime.start(welcome, input, { tenantId: 'acme' });
    await h.settle();
    const run = (await h.runtime.get('acme', r.id))!;
    expect(run.status).toBe('succeeded');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: ['ada@example.com'], cc: ['team@acme.example'], subject: 'Welcome, Ada <b>', html: 'Hi Ada &lt;b&gt;,<br>thanks.', messageId: `<${r.id}.hi@acme.example>` });
    replies = [550];
    const refused = await h.runtime.start(welcome, input, { tenantId: 'acme' });
    await h.settle();
    expect((await h.runtime.get('acme', refused.id))!.error).toMatchObject({ code: 'email.refused' });
  });

  it('sends through an HTTP provider with the idempotency key, the same on a retry', async () => {
    const keys: string[] = [];
    let status = 503;
    const fetch = async (_url: string, init: RequestInit) => {
      keys.push(new Headers(init.headers).get('idempotency-key')!);
      const s = status;
      status = 200;
      return new Response(JSON.stringify(s === 200 ? { id: 'em_1' } : { message: 'busy' }), { status: s });
    };
    const h = createTestRuntime({ handlers: builtInHandlers({ mail: resendTransport(fetch) }) });
    const r = await h.runtime.start(welcome, input, { tenantId: 'acme' });
    await h.settle();
    const run = (await h.runtime.get('acme', r.id))!;
    expect(run.steps.hi.output).toEqual({ messageId: 'em_1', accepted: ['ada@example.com', 'team@acme.example'], rejected: [] });
    expect(keys).toEqual([`${r.id}:hi`, `${r.id}:hi`]);
  });
});

/* ---------------------------------- ai.md ---------------------------------- */

describe('ai.md (AI-01)', () => {
  type Model = (messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>) => Promise<string>;
  // The guide's loop, as written there.
  async function generateWorkflow(model: Model, request: string, o: { allowedSteps?: string[]; rounds?: number } = {}): Promise<{ definition: WorkflowDefinition | null; issues: ValidationIssue[] }> {
    const registry = createStepRegistry();
    const steps = registry.list().map((m) => `${m.type}: ${m.description} Settings: ${m.settings.map((f) => f.name).join(', ')}`);
    const messages: Parameters<Model>[0] = [
      { role: 'system', content: `Write one KraftWizard workflow as JSON, and nothing else. JSON Schema: ${JSON.stringify(workflowSchema)}\nSteps:\n${steps.join('\n')}` },
      { role: 'user', content: request },
    ];
    let issues: ValidationIssue[] = [];
    for (let round = 0; round < (o.rounds ?? 3); round++) {
      const answer = await model(messages);
      messages.push({ role: 'assistant', content: answer });
      let parsed: unknown;
      try {
        parsed = JSON.parse(answer.replace(/^`{3}(?:json)?\s*|\s*`{3}$/g, ''));
      } catch (e) {
        messages.push({ role: 'user', content: `That isn't valid JSON (${(e as Error).message}). Answer with the workflow's JSON only.` });
        continue;
      }
      const result = validate(parsed, { registry, allowedSteps: o.allowedSteps ?? null });
      issues = result.issues;
      if (result.ok) return { definition: migrate(parsed, registry).definition, issues };
      const errors = issues.filter((i) => i.level === 'error').map((i) => `- ${i.code} at ${i.path ?? i.nodeId ?? '/'}: ${i.message}`);
      messages.push({ role: 'user', content: `The workflow has these problems; fix them and answer with the whole workflow again:\n${errors.join('\n')}` });
    }
    return { definition: null, issues };
  }

  const good = {
    id: 'wf_vip',
    schemaVersion: 1,
    name: 'Tell sales about big sign-ups',
    nodes: [
      { id: 'form', type: 'trigger.form', settings: { form: 'signup' } },
      { id: 'big', type: 'logic.filter', settings: { logic: 'all', conditions: [{ left: '{{form.teamSize}}', op: 'gte', right: '100' }] } },
      { id: 'tell', type: 'slack.message', settings: { connection: 'conn_slack', channel: '#sales', message: '{{form.company}} signed up' } },
    ],
    edges: [
      { id: 'e1', from: 'form', to: 'big' },
      { id: 'e2', from: 'big', to: 'tell' },
    ],
  };

  it('feeds validate()’s issues back until the model’s workflow is clean', async () => {
    const heard: string[] = [];
    // A model that answers with prose first, then a typo, then the fix.
    const answers = ['Sure! Here it is.', '```json\n' + JSON.stringify(good).replace('{{form.company}}', '{{from.company}}') + '\n```', JSON.stringify(good)];
    const model: Model = async (messages) => {
      heard.push(messages[messages.length - 1].content);
      return answers.shift()!;
    };
    const { definition, issues } = await generateWorkflow(model, 'When a big team signs up, tell #sales');
    expect(definition?.id).toBe('wf_vip');
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(heard[1]).toMatch(/isn't valid JSON/);
    expect(heard[2]).toContain('- ref.unknown at /nodes/2/settings/message: Uses {{from…}}');
    // The runtime accepts what came back.
    const h = createTestRuntime();
    expect((await h.runtime.test(definition!, { teamSize: 5, company: 'Acme' }, { tenantId: 'acme' })).status).toBe('filtered');
  });

  it('gives up after its rounds with the last issues, and the allowlist holds', async () => {
    const { definition, issues } = await generateWorkflow(async () => JSON.stringify(good), 'x', { allowedSteps: ['Triggers', 'Logic'], rounds: 2 });
    expect(definition).toBeNull();
    expect(issues.map((i) => [i.code, i.nodeId])).toContainEqual(['step.notAllowed', 'tell']);
  });
});
