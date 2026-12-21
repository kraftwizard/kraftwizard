/** The ops entry (milestone 4): compare runs, alerts, insights, log streaming, secret managers and the audit log. */
import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime, FakeClock } from '../testing';
import type { WorkflowDefinition, WorkflowNode, WorkflowEdge } from '../format/types';
import type { AuditEvent, RunEvent } from '../runtime/types';
import { compareRuns, watchAlerts, memoryChannel, insights, streamEvents, forLogs, datadogSink, splunkSink, httpSink, memorySink, cachedSecrets, vaultSecrets, awsSecrets, secretManagerCredentials, memoryAuditLog, auditToCsv } from '.';

const T = 'tenant_a';
function wf(nodes: Array<Partial<WorkflowNode> & { id: string; type: string }>, edges?: Array<Omit<WorkflowEdge, 'id'>>, extra: Partial<WorkflowDefinition> = {}): WorkflowDefinition {
  const ns = nodes.map((n) => ({ settings: {}, ...n })) as WorkflowNode[];
  const es = (edges ?? ns.slice(1).map((n, i) => ({ from: ns[i].id, to: n.id }))).map((e, i) => ({ id: `e${i + 1}`, ...e }));
  return { id: 'wf_ops', schemaVersion: 1, version: 1, name: 'Ops', nodes: ns, edges: es, ...extra };
}
const manual = { id: 'start', type: 'trigger.manual', settings: { inputs: 'score' } };
const routing = () =>
  wf(
    [
      manual,
      { id: 'route', type: 'logic.if', settings: { logic: 'all', conditions: [{ left: '{{start.score}}', op: 'gte', right: '70' }] } },
      { id: 'hot', type: 'util.set', settings: { name: 't', value: 'hot {{start.score}}' } },
      { id: 'cold', type: 'util.set', settings: { name: 't', value: 'cold' } },
    ],
    [
      { from: 'start', to: 'route' },
      { from: 'route', to: 'hot', port: 'true' },
      { from: 'route', to: 'cold', port: 'false' },
    ]
  );
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('compare runs (INS-11)', () => {
  it('finds where two runs’ paths split, the steps only one ran, and the outputs that differ', async () => {
    const h = createTestRuntime();
    const a = await h.runtime.test(routing(), { score: 80 }, { tenantId: T });
    const b = await h.runtime.test(routing(), { score: 20 }, { tenantId: T });
    const c = compareRuns(a, b, ['start', 'route', 'hot', 'cold']);
    expect(c.input).toEqual([{ path: 'score', before: 80, after: 20 }]);
    expect(c.splits).toEqual([{ nodeId: 'route', a: 'true', b: 'false' }]);
    expect(c.onlyA).toEqual(['hot']);
    expect(c.onlyB).toEqual(['cold']);
    expect(c.outputs.map((o) => o.nodeId)).toEqual(['route']);
    const again = await h.runtime.test(routing(), { score: 81 }, { tenantId: T });
    const d = compareRuns(a, again);
    expect(d.splits).toEqual([]);
    expect(d.outputs.find((o) => o.nodeId === 'hot')?.changes).toEqual([{ path: 'value', before: 'hot 80', after: 'hot 81' }]);
    expect(compareRuns(a, a).same).toBe(true);
  });
});

describe('alert rules (OBS-08)', () => {
  it('alerts on failed runs past a threshold, slow runs, missed schedules and connection problems, with a cooldown', async () => {
    const clock = new FakeClock('2026-03-02T10:00:00Z');
    const h = createTestRuntime({ clock });
    const ch = memoryChannel();
    const failing = vi.fn();
    const stop = watchAlerts(h.runtime, {
      rules: [{ kind: 'failedRuns', threshold: 2, windowMinutes: 10 }, { kind: 'slowRuns', seconds: 60 }, { kind: 'missedSchedules' }, { kind: 'connectionProblems' }],
      channels: [ch, () => failing() ?? Promise.reject(new Error('pager down'))],
      now: () => clock.now(),
    });
    const bad = wf([manual, { id: 'x', type: 'util.set', settings: { name: '1bad', value: '1' } }]);
    await h.runtime.test(bad, {}, { tenantId: T });
    await tick();
    expect(ch.alerts).toEqual([]);
    const second = await h.runtime.test(bad, {}, { tenantId: T });
    await tick();
    expect(ch.alerts).toHaveLength(1);
    expect(ch.alerts[0]).toMatchObject({ rule: 'failedRuns', tenantId: T, workflowId: 'wf_ops', message: '2 runs of wf_ops failed in 10 minutes' });
    expect(ch.alerts[0].runIds).toContain(second.id);
    expect(failing).toHaveBeenCalled();
    // Within the cooldown, more failures don't alert again.
    await h.runtime.test(bad, {}, { tenantId: T });
    await tick();
    expect(ch.alerts.filter((a) => a.rule === 'failedRuns')).toHaveLength(1);
    // A run with a two-minute delay is slow.
    const slow = wf([manual, { id: 'w', type: 'logic.delay', settings: { amount: 2, unit: 'minutes' } }]);
    await h.runtime.start(slow, {}, { tenantId: T });
    await h.settle();
    await tick();
    expect(ch.alerts.find((a) => a.rule === 'slowRuns')?.message).toMatch(/took 120 s, over 60 s/);
    stop();
    await h.runtime.test(bad, {}, { tenantId: 'other' });
    await tick();
    expect(ch.alerts.some((a) => a.tenantId === 'other')).toBe(false);
  });

  it('applies rules per tenant and per workflow', async () => {
    const h = createTestRuntime();
    const ch = memoryChannel();
    watchAlerts(h.runtime, { rules: (tenantId) => (tenantId === 'vip' ? [{ kind: 'failedRuns', workflowId: 'wf_ops' }] : []), channels: [ch] });
    const bad = wf([manual, { id: 'x', type: 'util.set', settings: { name: '1bad', value: '1' } }]);
    await h.runtime.test(bad, {}, { tenantId: T });
    await h.runtime.test({ ...bad, id: 'wf_other' }, {}, { tenantId: 'vip' });
    await tick();
    expect(ch.alerts).toEqual([]);
    await h.runtime.test(bad, {}, { tenantId: 'vip' });
    await tick();
    expect(ch.alerts).toHaveLength(1);
  });
});

describe('insights (OBS-09)', () => {
  it('counts runs, success rates, durations and volume per workflow from the host’s run history', async () => {
    const clock = new FakeClock('2026-03-02T10:00:00Z');
    const h = createTestRuntime({ clock });
    const ok = wf([manual, { id: 'w', type: 'logic.delay', settings: { amount: 1, unit: 'minutes' } }]);
    const bad = wf([manual, { id: 'x', type: 'util.set', settings: { name: '1bad', value: '1' } }], undefined, { id: 'wf_bad' });
    for (let i = 0; i < 3; i++) await h.runtime.start(ok, {}, { tenantId: T });
    await h.runtime.start(bad, {}, { tenantId: T });
    await h.settle();
    clock.advance(86_400_000);
    await h.runtime.start(ok, {}, { tenantId: T });
    await h.settle();
    await h.runtime.test(ok, {}, { tenantId: T });
    const r = await insights(h.runtime, T, { from: '2026-03-02T00:00:00Z', to: '2026-03-04T00:00:00Z' });
    expect(r.totals).toMatchObject({ runs: 5, succeeded: 4, failed: 1, successRate: 0.8 });
    const ops = r.workflows.find((w) => w.workflowId === 'wf_ops')!;
    expect(ops).toMatchObject({ runs: 4, successRate: 1, durationMs: { p50: 60_000, p95: 60_000, avg: 60_000 } });
    expect(ops.series.map((s) => s.runs)).toEqual([3, 1, 0]);
    expect(r.workflows.find((w) => w.workflowId === 'wf_bad')).toMatchObject({ successRate: 0, series: [{ runs: 1, failed: 1 }, { runs: 0 }, { runs: 0 }] });
  });
});

describe('log streaming (OBS-10)', () => {
  it('streams the runtime’s events in batches, without approval tokens or links', async () => {
    const h = createTestRuntime({ approvalLink: ({ token }) => `https://app.example/a?t=${token}` });
    const sink = memorySink();
    const s = streamEvents(h.runtime, sink, { batchSize: 1000, flushMs: 10_000 });
    const d = wf([manual, { id: 'ok', type: 'approval.request', settings: { approver: 'ann' } }]);
    await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    await tick();
    await s.stop();
    const events = sink.batches.flat();
    const requested = events.find((e) => e.type === 'approval.requested')!;
    expect(requested.data).toMatchObject({ approver: 'ann' });
    expect(JSON.stringify(events)).not.toMatch(/kwt_|app\.example/);
    expect(events.map((e) => e.type)).toContain('run.waiting');
  });

  it('retries a batch the service refuses, and formats each connector’s request', async () => {
    const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
    let fail = true;
    const fetch = async (url: string, init: { headers: Record<string, string>; body: string }) => {
      calls.push({ url, headers: init.headers, body: init.body });
      return fail ? { ok: false, status: 503 } : { ok: true, status: 202 };
    };
    const e: RunEvent = { schema: 'kw.run-event/1', id: 'evt_1', type: 'run.failed', at: '2026-03-02T10:00:00.000Z', tenantId: T, runId: 'run_1', workflowId: 'wf_ops', version: 1 };
    await expect(datadogSink({ apiKey: 'dd_test', fetch }).send([e])).rejects.toThrow(/503/);
    fail = false;
    await datadogSink({ apiKey: 'dd_test', site: 'datadoghq.eu', fetch }).send([e]);
    expect(calls.at(-1)!.url).toBe('https://http-intake.logs.datadoghq.eu/api/v2/logs');
    expect(calls.at(-1)!.headers['DD-API-KEY']).toBe('dd_test');
    expect(JSON.parse(calls.at(-1)!.body)[0]).toMatchObject({ ddsource: 'kraftwizard', status: 'error', ddtags: 'event:run.failed,tenant:tenant_a,workflow:wf_ops', kw: { id: 'evt_1' } });
    await splunkSink({ url: 'https://splunk.example:8088/', token: 'hec_test', fetch }).send([e, e]);
    expect(calls.at(-1)!.url).toBe('https://splunk.example:8088/services/collector/event');
    expect(calls.at(-1)!.headers.authorization).toBe('Splunk hec_test');
    expect(calls.at(-1)!.body.split('\n').map((l) => JSON.parse(l).time)).toEqual([1772445600, 1772445600]);
    await httpSink({ url: 'https://logs.example/in', headers: { 'x-key': 'k' }, fetch }).send([e]);
    expect(JSON.parse(calls.at(-1)!.body)).toEqual([e]);

    // A refused batch stays and goes again.
    const h = createTestRuntime();
    let n = 0;
    const flaky = { send: vi.fn(async () => (n++ === 0 ? Promise.reject(new Error('down')) : undefined)) };
    const s = streamEvents(h.runtime, flaky, { batchSize: 1000, flushMs: 10_000 });
    await h.runtime.test(wf([manual]), {}, { tenantId: T });
    await tick();
    await s.flush();
    await s.flush();
    await s.stop();
    expect(flaky.send).toHaveBeenCalledTimes(2);
    expect((flaky.send.mock.calls[0] as unknown as [RunEvent[]])[0]).toEqual((flaky.send.mock.calls[1] as unknown as [RunEvent[]])[0]);
    expect(forLogs({ ...e, data: { token: 'x', links: {}, keep: 1 } }).data).toEqual({ keep: 1 });
  });
});

describe('external secret managers (TEN-14)', () => {
  it('reads Vault’s KV v2 API and AWS Secrets Manager, per tenant, cached', async () => {
    const seen: string[] = [];
    const fetch = async (url: string, init: { headers: Record<string, string> }) => {
      seen.push(`${url} ${init.headers['X-Vault-Token']}`);
      if (url.endsWith('/missing')) return { ok: false, status: 404, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ data: { data: { value: `v-${url.split('/').at(-1)}` } } }) };
    };
    const vault = vaultSecrets({ address: 'https://vault.example/', token: 's.test', path: (t, n) => `tenants/${t}/${n}`, fetch });
    expect(await vault(T, 'API_KEY')).toBe('v-API_KEY');
    expect(seen[0]).toBe('https://vault.example/v1/secret/data/tenants/tenant_a/API_KEY s.test');
    expect(await vault(T, 'missing')).toBeUndefined();
    const store: Record<string, string> = { 'kw/tenant_a/DB': JSON.stringify({ password: 'pw-a' }) };
    const aws = awsSecrets({
      getSecretValue: async (id) => {
        if (!(id in store)) throw Object.assign(new Error('nope'), { name: 'ResourceNotFoundException' });
        return { SecretString: store[id] };
      },
      secretId: (t, n) => `kw/${t}/${n}`,
      jsonKey: 'password',
    });
    expect(await aws(T, 'DB')).toBe('pw-a');
    expect(await aws('tenant_b', 'DB')).toBeUndefined();
    // Cached for the time to live; a run uses the value the way it uses any secret.
    let now = 0;
    const counted = vi.fn(vault);
    const cached = cachedSecrets(counted, { ttlMs: 1000, now: () => now });
    await cached(T, 'API_KEY');
    await cached(T, 'API_KEY');
    expect(counted).toHaveBeenCalledTimes(1);
    now = 1001;
    await cached(T, 'API_KEY');
    expect(counted).toHaveBeenCalledTimes(2);
    const h = createTestRuntime({ credentials: secretManagerCredentials({ secret: cached }) });
    const d = wf([manual, { id: 'use', type: 'util.set', settings: { name: 'k', value: '{{secrets.API_KEY}}' } }]);
    const r = await h.runtime.test(d, {}, { tenantId: T });
    expect(r.status).toBe('succeeded');
    expect(JSON.stringify(r)).not.toContain('v-API_KEY');
  });
});

describe('audit log (TEN-15)', () => {
  it('keeps audit events, filters them by tenant, actor, action, target and time, and exports CSV safe for spreadsheets', async () => {
    const log = memoryAuditLog();
    const clock = new FakeClock('2026-03-02T10:00:00Z');
    const h = createTestRuntime({ clock, audit: log.sink });
    const d = wf([manual, { id: 'x', type: 'util.set', settings: { name: '1bad', value: '1' } }]);
    const run = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    await h.runtime.retry(T, run.id, 'ada');
    clock.advance(60_000);
    await h.runtime.activate({ ...d, nodes: [manual], edges: [] }, { tenantId: 'other', by: '=cmd' });
    expect(log.query({ tenantId: T }).items.map((e) => e.action)).toEqual(['run.retried']);
    expect(log.query({ actor: 'ada' }).items).toHaveLength(1);
    expect(log.query({ targetType: 'workflow' }).items[0].tenantId).toBe('other');
    expect(log.query({ from: '2026-03-02T10:00:30Z' }).items.map((e) => e.action)).toEqual(['workflow.activated']);
    expect(log.query({}, { limit: 1 }).cursor).toBe('1');
    const csv = auditToCsv(log.query().items as AuditEvent[]);
    expect(csv.split('\r\n')[0]).toBe('at,tenantId,actorType,actorId,actorName,action,targetType,targetId,workflowId,data');
    expect(csv).toContain(`"'=cmd"`);
  });
});
