import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import { jsonLogger, otelTracer, type OtelApi } from '.';
import type { WorkflowDefinition } from '../format/types';

const def: WorkflowDefinition = {
  id: 'wf_obs',
  schemaVersion: 1,
  version: 3,
  name: 'Observed',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'note', type: 'util.set', settings: { name: 'n', value: '1' } },
    { id: 'shout', type: 'app.shout', settings: {} },
  ],
  edges: [
    { id: 'e1', from: 'start', to: 'note' },
    { id: 'e2', from: 'note', to: 'shout' },
  ],
};

/** A stand-in for @opentelemetry/api that records each span and its parent. */
function fakeOtel() {
  type Rec = { name: string; attributes: Record<string, unknown>; startTime?: number; parent?: Rec; ended: boolean; errors: string[]; status?: number };
  const spans: Rec[] = [];
  const api: OtelApi = {
    trace: {
      getTracer: () => ({
        startSpan(name, options = {}, context) {
          const rec: Rec = { name, attributes: { ...options.attributes }, startTime: options.startTime, parent: (context as { span?: Rec } | undefined)?.span, ended: false, errors: [] };
          spans.push(rec);
          return {
            setAttribute: (k: string, v: unknown) => void (rec.attributes[k] = v),
            recordException: (e: Error) => void rec.errors.push(e.message),
            setStatus: (s: { code: number }) => void (rec.status = s.code),
            end: () => void (rec.ended = true),
            rec,
          } as never;
        },
      }),
      setSpan: (_ctx, span) => ({ span: (span as unknown as { rec: Rec }).rec }),
    },
    context: { active: () => ({}) },
  };
  return { api, spans };
}

describe('observability (G-25)', () => {
  it('traces each job, each step inside its job, and each run from its start to its end, through OpenTelemetry', async () => {
    const { api, spans } = fakeOtel();
    const h = createTestRuntime({ tracer: otelTracer(api), handlers: { 'app.shout': () => Promise.reject(Object.assign(new Error('nope'), { code: 'app.nope', retryable: false })) } });
    h.runtime.registry.register({ type: 'app.shout', version: 1, label: 'Shout', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const r = await h.runtime.start(def, {}, { tenantId: 't1' });
    h.clock.advance(5000);
    await h.settle();
    const steps = spans.filter((s) => s.name === 'kw.step');
    expect(steps.map((s) => s.attributes['kw.step'])).toEqual(['note', 'shout']);
    for (const s of steps) expect(s.parent?.name).toBe('kw.job');
    expect(steps[1]).toMatchObject({ errors: ['nope'], status: 2, ended: true });
    const run = spans.find((s) => s.name === 'kw.run')!;
    expect(run.attributes).toMatchObject({ 'kw.tenant': 't1', 'kw.run': r.id, 'kw.workflow': 'wf_obs', 'kw.workflow.version': 3, 'kw.run.status': 'failed' });
    expect(run.startTime).toBe(Date.parse((await h.runtime.get('t1', r.id))!.startedAt!));
    expect(run.errors).toHaveLength(1);
    expect(spans.every((s) => s.ended)).toBe(true);
    // IDs only: no input, output or setting reaches a span.
    expect(JSON.stringify(spans.map((s) => s.attributes))).not.toContain('"n"');
  });

  it('logs JSON lines that carry the tenant, run and step', async () => {
    const lines: string[] = [];
    const h = createTestRuntime({
      logger: jsonLogger({ write: (l) => void lines.push(l), level: 'info', fields: { service: 'workers' }, now: () => 0 }),
      handlers: { 'app.shout': (ctx) => (ctx.log.info('shouting', { loud: true }), ctx.log.debug('dropped'), { output: {} }) },
    });
    h.runtime.registry.register({ type: 'app.shout', version: 1, label: 'Shout', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const r = await h.runtime.start(def, {}, { tenantId: 't1' });
    await h.settle();
    expect(lines.map((l) => JSON.parse(l))).toEqual([{ time: '1970-01-01T00:00:00.000Z', level: 'info', msg: 'shouting', service: 'workers', tenantId: 't1', runId: r.id, workflowId: 'wf_obs', stepId: 'shout', loud: true }]);
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    jsonLogger({ write: (l) => void lines.push(l) }).error('still logged', cycle);
    expect(JSON.parse(lines.at(-1)!)).toMatchObject({ level: 'error', msg: 'still logged' });
  });

  it('reports queue depth, open runs and each tenant’s lag as gauges', async () => {
    const gauges: Array<[string, number, Record<string, string> | undefined]> = [];
    const h = createTestRuntime({ metrics: { counter() {}, histogram() {}, gauge: (n, v, a) => void gauges.push([n, v, a]) } });
    const quick = { ...def, nodes: def.nodes.slice(0, 2), edges: def.edges.slice(0, 1) };
    await h.runtime.start(quick, {}, { tenantId: 'slow' });
    h.clock.advance(30_000);
    await h.runtime.start(quick, {}, { tenantId: 'fast' });
    await h.runtime.observe();
    const by = (name: string) => gauges.filter((g) => g[0] === name);
    expect(by('kw.queue.due')[0][1]).toBe(2);
    expect(by('kw.runs.open')).toEqual([['kw.runs.open', 2, { status: 'queued' }]]);
    expect(by('kw.queue.tenant_lag_ms')).toEqual([
      ['kw.queue.tenant_lag_ms', 30_000, { tenant: 'slow' }],
      ['kw.queue.tenant_lag_ms', 0, { tenant: 'fast' }],
    ]);
  });
});
