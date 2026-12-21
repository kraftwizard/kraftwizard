import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import { FatalError } from './errors';
import { hashAt, hashValue, HASH_PREFIX } from './sensitive';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';

describe('hashAt', () => {
  it('hashes the value at a path, through arrays with *, and leaves the input alone', () => {
    const v = { a: { phone: '+44 7700 900123', keep: 1 }, list: [{ ssn: '1' }, { ssn: '2' }] };
    const out = hashAt(hashAt(v, ['a', 'phone']), ['list', '*', 'ssn']) as typeof v;
    expect(out.a.phone).toBe(hashValue('+44 7700 900123'));
    expect(out.a.keep).toBe(1);
    expect(out.list.map((x) => x.ssn.startsWith(HASH_PREFIX))).toEqual([true, true]);
    expect(v.a.phone).toBe('+44 7700 900123');
  });

  it('returns the same object when nothing matches, and never hashes a hash twice', () => {
    const v = { a: 1 };
    expect(hashAt(v, ['b', 'c'])).toBe(v);
    const once = hashAt('x', []);
    expect(hashAt(once, [])).toBe(once);
  });
});

describe('dontStore (TEN-08)', () => {
  const PHONE = '+44 7700 900123';
  const def: WorkflowDefinition = {
    id: 'wf_pd',
    schemaVersion: 1,
    name: 'Personal data',
    nodes: [
      { id: 'start', type: 'trigger.manual', settings: { inputs: 'phone' } },
      { id: 'note', type: 'util.set', settings: { name: 'contact', value: 'Call {{start.phone}}' } },
      { id: 'list', type: 'util.transform', settings: { mapping: 'people: {{start.people}}' } },
      { id: 'call', type: 'http.request', settings: { url: 'https://x.example', body: '{{start.phone}}' } },
    ],
    edges: [
      { id: 'e1', from: 'start', to: 'note' },
      { id: 'e2', from: 'note', to: 'list' },
      { id: 'e3', from: 'list', to: 'call' },
    ],
  };
  const input = { phone: PHONE, name: 'Ada', people: [{ ssn: '078-05-1120' }, { ssn: '219-09-9999' }] };

  it('keeps only hashes of marked values once the run finishes, while steps still saw the real ones', async () => {
    const seen: unknown[] = [];
    const h = createTestRuntime({
      dontStore: ['start.phone', 'start.people.*.ssn', 'note.value', 'vars.contact', 'list.people.*.ssn'],
      limits: { inlineOutputBytes: 52 },
      handlers: { 'http.request': (ctx) => (seen.push(ctx.settings.body), { output: { status: 200 } }) },
    });
    const r = await h.runtime.start(def, input, { tenantId: T });
    await h.settle();
    const done = (await h.storage.getRun(T, r.id))!;
    expect(seen).toEqual([PHONE]);
    expect(done.run.status).toBe('succeeded');
    const stored = JSON.stringify(done);
    expect(stored).not.toContain('7700');
    expect(stored).not.toContain('078-05-1120');
    expect((done.run.input as typeof input).phone).toBe(hashValue(PHONE));
    expect((done.run.input as typeof input).name).toBe('Ada');
    expect(done.run.steps.note.output).toEqual({ name: 'contact', value: hashValue(`Call ${PHONE}`) });
    // The list's output was over the inline cap, so it lives in a blob: that is hashed too.
    const ref = done.run.steps.list.outputRef!;
    expect(ref).toBeTruthy();
    expect(await h.storage.getBlob(T, ref)).not.toContain('078-05-1120');
    expect(done.run.hashedPaths?.sort()).toEqual(['list.people.*.ssn', 'note.value', 'start.people.*.ssn', 'start.phone', 'vars.contact']);
  });

  it('leaves a waiting run’s data alone until it finishes', async () => {
    const h = createTestRuntime({ dontStore: ['start.phone'] });
    const waiting: WorkflowDefinition = {
      ...def,
      nodes: [def.nodes[0], { id: 'wait', type: 'logic.delay', settings: { amount: 1, unit: 'days' } }],
      edges: [{ id: 'e1', from: 'start', to: 'wait' }],
    };
    const r = await h.runtime.start(waiting, input, { tenantId: T });
    await h.runtime.drain();
    expect(((await h.runtime.get(T, r.id))!.input as typeof input).phone).toBe(PHONE);
    await h.settle();
    expect(((await h.runtime.get(T, r.id))!.input as typeof input).phone).toBe(hashValue(PHONE));
  });

  it('refuses to retry or replay a run whose data wasn’t stored', async () => {
    const h = createTestRuntime({
      dontStore: () => ['start.phone'],
      handlers: {
        'http.request': () => {
          throw new FatalError('400');
        },
      },
    });
    const r = await h.runtime.start({ ...def, nodes: [def.nodes[0], def.nodes[3]], edges: [{ id: 'e1', from: 'start', to: 'call' }] }, input, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('failed');
    await expect(h.runtime.retry(T, r.id)).rejects.toThrow(/wasn’t stored/);
    await expect(h.runtime.replay(T, r.id)).rejects.toThrow(/wasn’t stored/);
  });

  it('changes nothing without the option', async () => {
    const h = createTestRuntime();
    const r = await h.runtime.start({ ...def, nodes: [def.nodes[0]], edges: [] }, input, { tenantId: T });
    await h.settle();
    const run = (await h.runtime.get(T, r.id))!;
    expect((run.input as typeof input).phone).toBe(PHONE);
    expect(run.hashedPaths).toBeUndefined();
  });
});
