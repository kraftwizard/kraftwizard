/**
 * @kraftwizard/workflow-core/partners — more than one connector partner
 *. A workflow names a connection, never a partner, so the CRM,
 * spreadsheet, task and Record changed steps work the same whichever partner
 * a connection lives with:
 *
 * - `routedPartner()` sends each call to the partner that holds the step's
 *   connection, so tenants can be on different partners, and moving one is a
 *   change to your connection records, not to any workflow.
 * - `httpPartner()` speaks a small JSON-over-HTTP contract, for a partner
 *   behind your own service (or a partner that offers it), guarded like every
 *   outbound call.
 * - `describePartnerConformance()` is the behaviour every partner adapter
 *   must have, to run against yours.
 *
 * @module
 */
import { FatalError, RetryableError } from '../runtime/errors';
import { bodyLimit, guardedFetch, readBody, retryAfterMs, type HttpOptions } from '../steps-external/http';
import type { PartnerAdapter, PartnerList, PartnerOption } from '../steps-external/apps';

export type { PartnerAdapter };

/* ---------------------------------- routing ---------------------------------- */

/** The partners {@link routedPartner} chooses among, and which holds each connection. */
export interface RoutedPartnerOptions {
  /** The partners, by a name of yours, e.g. `{ nango: …, pipedream: … }`. */
  partners: Record<string, PartnerAdapter>;
  /** Which partner holds a tenant's connection. From your connection records. */
  partnerOf(tenantId: string, connectionId: string): string | undefined | Promise<string | undefined>;
}

/**
 * One adapter over several partners: each call goes to the partner holding
 * the step's connection. A connection no partner holds fails the step, so it
 * never runs against the wrong one.
 */
export function routedPartner(o: RoutedPartnerOptions): PartnerAdapter {
  const pick = async (tenantId: string, connectionId: string): Promise<PartnerAdapter> => {
    const name = await o.partnerOf(tenantId, connectionId);
    const partner = name !== undefined && Object.prototype.hasOwnProperty.call(o.partners, name) ? o.partners[name] : undefined;
    if (!partner) throw new FatalError(`No connector partner holds the connection ${connectionId}`, { code: 'partner.unknown' });
    return partner;
  };
  return {
    createRecord: async (i) => (await pick(i.tenantId, i.connectionId)).createRecord(i),
    appendRow: async (i) => (await pick(i.tenantId, i.connectionId)).appendRow(i),
    createTask: async (i) => (await pick(i.tenantId, i.connectionId)).createTask(i),
    poll: async (i) => (await pick(i.tenantId, i.connectionId)).poll(i),
    list: async (i) => {
      const partner = await pick(i.tenantId, i.connectionId);
      return partner.list ? partner.list(i) : [];
    },
  };
}

/* ------------------------------------ HTTP ------------------------------------ */

/** Where {@link httpPartner} finds the contract, and the token for each tenant. */
export interface HttpPartnerOptions extends HttpOptions {
  /** Where the contract is served, e.g. `https://connectors.internal/v1`. */
  baseUrl: string;
  /** The bearer token for a tenant's calls. */
  token?: (tenantId: string) => string | Promise<string>;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * A partner over HTTP. Each operation is a POST of JSON to `baseUrl` +
 * `/records`, `/rows`, `/tasks`, `/changes` or `/lists` (a picker's choices,
 * answered `{ items: [{ value, label }] }`), with the tenant in
 * `x-kw-tenant`, the step's key in `idempotency-key` (the same on every retry)
 * and the tenant's token as a bearer token. 429 and 5xx are retried; 401 and
 * 403 fail with `partner.auth`; an answer that isn't the shape asked for fails
 * with `partner.response`.
 */
export function httpPartner(o: HttpPartnerOptions): PartnerAdapter {
  const base = o.baseUrl.replace(/\/$/, '');
  async function call(path: string, tenantId: string, body: Record<string, unknown>, idempotencyKey?: string): Promise<Record<string, unknown>> {
    const headers = new Headers({ 'content-type': 'application/json', accept: 'application/json', 'x-kw-tenant': tenantId });
    if (idempotencyKey) headers.set('idempotency-key', idempotencyKey);
    if (o.token) headers.set('authorization', `Bearer ${await o.token(tenantId)}`);
    const res = await guardedFetch(new URL(`${base}${path}`), { method: 'POST', headers, body: JSON.stringify(body) }, o);
    const text = await readBody(res, bodyLimit(o));
    let data: unknown = undefined;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      // Answered below by status, or as a bad response.
    }
    const said = isObject(data) && typeof data.error === 'string' ? `: ${data.error.slice(0, 200)}` : '';
    if (res.status === 429 || res.status >= 500) throw new RetryableError(`The connector partner answered ${res.status}${said}`, { code: 'partner.unavailable', retryAfterMs: retryAfterMs(res.headers.get('retry-after')) });
    if (res.status === 401 || res.status === 403) throw new FatalError(`The connector partner refused the connection${said}`, { code: 'partner.auth' });
    if (res.status >= 400) throw new FatalError(`The connector partner answered ${res.status}${said}`, { code: `partner.${res.status}` });
    if (!isObject(data)) throw new FatalError('The connector partner’s answer wasn’t JSON', { code: 'partner.response' });
    return data;
  }
  const bad = (what: string): never => {
    throw new FatalError(`The connector partner’s answer had no ${what}`, { code: 'partner.response' });
  };
  return {
    async createRecord({ tenantId, idempotencyKey, ...i }) {
      const d = await call('/records', tenantId, i, idempotencyKey);
      if (typeof d.id !== 'string') bad('record ID');
      return { id: d.id as string, ...(typeof d.url === 'string' ? { url: d.url } : {}), ...(isObject(d.record) ? { record: d.record } : {}) };
    },
    async appendRow({ tenantId, idempotencyKey, ...i }) {
      const d = await call('/rows', tenantId, i, idempotencyKey);
      if (typeof d.row !== 'number') bad('row number');
      return { row: d.row as number, ...(typeof d.range === 'string' ? { range: d.range } : {}), values: Array.isArray(d.values) ? d.values : i.values };
    },
    async createTask({ tenantId, idempotencyKey, ...i }) {
      const d = await call('/tasks', tenantId, i, idempotencyKey);
      if (typeof d.id !== 'string') bad('task ID');
      return { id: d.id as string, ...(typeof d.url === 'string' ? { url: d.url } : {}), due: typeof d.due === 'string' ? d.due : null };
    },
    async poll({ tenantId, ...i }) {
      const d = await call('/changes', tenantId, i);
      if (!Array.isArray(d.records) || typeof d.cursor !== 'string') bad('records and cursor');
      const records = (d.records as unknown[]).filter((r): r is { key: string; record: Record<string, unknown>; previous?: Record<string, unknown> } => isObject(r) && typeof r.key === 'string' && isObject(r.record));
      return { records, cursor: d.cursor as string };
    },
    async list({ tenantId, ...i }) {
      const d = await call('/lists', tenantId, i);
      if (!Array.isArray(d.items)) bad('items');
      return (d.items as unknown[]).filter((x): x is PartnerOption => isObject(x) && typeof x.value === 'string' && typeof x.label === 'string').map((x) => ({ value: x.value, label: x.label }));
    },
  };
}

/* --------------------------------- conformance --------------------------------- */

interface Matchers {
  toBe(value: unknown): void;
  toEqual(value: unknown): void;
  toBeGreaterThan(n: number): void;
}

/** The test functions of vitest, jest or node:test-with-expect. */
export interface PartnerConformanceTest {
  describe(name: string, fn: () => void): void;
  it(name: string, fn: () => Promise<void>): void;
  expect(value: unknown): Matchers;
}

/**
 * A partner under test, with a way to make a change the Record changed
 * trigger should see, as the partner's own system would.
 */
export interface PartnerUnderTest {
  partner: PartnerAdapter;
  /** Records a change in the partner's system. */
  change(c: { connectionId: string; source: string; event: 'created' | 'updated' | 'deleted'; key: string; record: Record<string, unknown> }): Promise<void> | void;
}

/**
 * What every partner adapter must do, so a workflow behaves the same on any
 * partner: a retried call with the same key does the work once, rows number
 * up, tasks keep their due date, and polling returns each change once, in
 * order, from its cursor.
 */
export function describePartnerConformance(name: string, create: () => Promise<PartnerUnderTest> | PartnerUnderTest, t: PartnerConformanceTest): void {
  const T = 'tenant_conf';
  t.describe(`${name}: connector partner conformance`, () => {
    t.it('creates a record once per idempotency key', async () => {
      const { partner } = await create();
      const input = { tenantId: T, connectionId: 'c1', object: 'deal', title: 'Acme', fields: { amount: '100' }, idempotencyKey: 'k1' };
      const a = await partner.createRecord(input);
      const b = await partner.createRecord(input);
      t.expect(typeof a.id).toBe('string');
      t.expect(b.id).toBe(a.id);
      const c = await partner.createRecord({ ...input, idempotencyKey: 'k2' });
      t.expect(c.id === a.id).toBe(false);
    });

    t.it('appends rows in order, once per key', async () => {
      const { partner } = await create();
      const row = (key: string, values: string[]) => partner.appendRow({ tenantId: T, connectionId: 'c1', spreadsheet: 's', sheet: 'Sheet1', values, idempotencyKey: key });
      const first = await row('r1', ['a']);
      const again = await row('r1', ['a']);
      const second = await row('r2', ['b']);
      t.expect(again.row).toBe(first.row);
      t.expect(second.row).toBeGreaterThan(first.row);
      t.expect(second.values).toEqual(['b']);
    });

    t.it('creates a task with its due date, once per key', async () => {
      const { partner } = await create();
      const input = { tenantId: T, connectionId: 'c1', title: 'Call Ada', due: '2026-03-04', idempotencyKey: 't1' };
      const a = await partner.createTask(input);
      t.expect((await partner.createTask(input)).id).toBe(a.id);
      t.expect(a.due).toBe('2026-03-04');
    });

    t.it('returns each change once, in order, from its cursor', async () => {
      const under = await create();
      const poll = (cursor?: string) => under.partner.poll({ tenantId: T, connectionId: 'c1', source: 'deals', event: 'updated', ...(cursor !== undefined ? { cursor } : {}) });
      const start = await poll();
      await under.change({ connectionId: 'c1', source: 'deals', event: 'updated', key: 'd1', record: { stage: 'won' } });
      await under.change({ connectionId: 'c1', source: 'contacts', event: 'updated', key: 'p1', record: {} });
      await under.change({ connectionId: 'c1', source: 'deals', event: 'updated', key: 'd2', record: { stage: 'lost' } });
      const next = await poll(start.cursor);
      t.expect(next.records.map((r) => r.key)).toEqual(['d1', 'd2']);
      t.expect((await poll(next.cursor)).records).toEqual([]);
    });

    t.it('lists a picker’s choices as values and labels, stages by pipeline, when it lists', async () => {
      const { partner } = await create();
      if (!partner.list) return;
      const list = (l: PartnerList, pipeline?: string) => partner.list!({ tenantId: T, connectionId: 'c1', list: l, ...(pipeline ? { pipeline } : {}) });
      const pipelines = await list('crm.pipelines');
      t.expect(pipelines.length).toBeGreaterThan(0);
      for (const l of ['crm.pipelines', 'sheets.files', 'sources'] as const) for (const o of await list(l)) t.expect([typeof o.value, typeof o.label]).toEqual(['string', 'string']);
      t.expect(Array.isArray(await list('crm.stages', pipelines[0].value))).toBe(true);
    });
  });
}
