import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import { createStepRegistry } from '../steps/registry';
import { FatalError, TokenError } from './errors';
import type { StepHandler } from './types';
import type { StepManifest } from '../steps/types';
import type { WorkflowDefinition } from '../format/types';

/** A custom step that asks an outside renderer for a PDF and waits for it to call back (EMB-20). */
const renderPdf: StepManifest = {
  type: 'docs.renderPdf',
  version: 1,
  label: 'Render PDF',
  group: 'Actions',
  icon: 'file',
  description: 'Asks the document service for a PDF and waits for it.',
  ports: [
    { id: 'out', label: '' },
    { id: 'timeout', label: 'Timed out' },
  ],
  settings: [],
  output: { type: 'object', properties: { url: { type: 'string' }, timedOut: { type: 'boolean' } } },
};

const def: WorkflowDefinition = {
  id: 'wf_pdf',
  schemaVersion: 1,
  name: 'Invoice PDF',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'pdf', type: 'docs.renderPdf', settings: {} },
    { id: 'done', type: 'util.set', settings: { name: 'url', value: '{{pdf.url}}' } },
  ],
  edges: [
    { id: 'e1', from: 'start', to: 'pdf' },
    { id: 'e2', from: 'pdf', to: 'done' },
  ],
};

function setup() {
  const outside: Array<{ token: string; runId: string }> = [];
  const handler: StepHandler = async (ctx) => {
    if (ctx.resumed?.by === 'callback') return { output: { url: String((ctx.resumed.payload as { url?: string })?.url ?? '') } };
    if (ctx.resumed?.by === 'deadline') return { output: { timedOut: true }, port: 'timeout' };
    const { token, wait } = ctx.suspend({ timeoutSeconds: 3600 });
    outside.push({ token, runId: ctx.runId });
    return wait;
  };
  const h = createTestRuntime({ registry: createStepRegistry([renderPdf]), handlers: { 'docs.renderPdf': handler } });
  return { h, outside };
}

describe('steps that wait for a callback (EMB-20)', () => {
  it('holds no worker while it waits, and continues once when the outside system calls back', async () => {
    const { h, outside } = setup();
    const r = await h.runtime.start(def, {}, { tenantId: 't1' });
    await h.runtime.drain();
    const waiting = (await h.runtime.get('t1', r.id))!;
    expect(waiting.status).toBe('waiting');
    expect(waiting.waiting).toMatchObject({ kind: 'callback', nodeId: 'pdf' });
    expect(JSON.stringify(waiting)).not.toContain(outside[0].token);
    expect((await h.queue.stats()).leased).toBe(0);
    await h.runtime.resumeWait(outside[0].token, { url: 'https://docs.example.com/inv-1.pdf' });
    await expect(h.runtime.resumeWait(outside[0].token, { url: 'again' })).rejects.toBeInstanceOf(TokenError);
    await h.runtime.drain();
    const done = (await h.runtime.get('t1', r.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.done.output).toEqual({ name: 'url', value: 'https://docs.example.com/inv-1.pdf' });
    expect(await h.runtime.decide('t1', r.id, 'approved').catch((e) => e.code)).toBe('run.state');
  });

  it('lets the handler decide what a timeout means', async () => {
    const { h } = setup();
    const r = await h.runtime.start(def, {}, { tenantId: 't1' });
    await h.settle();
    const done = (await h.runtime.get('t1', r.id))!;
    expect(done.steps.pdf).toMatchObject({ status: 'succeeded', port: 'timeout', output: { timedOut: true } });
    expect(done.steps.done.status).toBe('skipped');
  });

  it('resumes at once in a test run, with a payload saying so', async () => {
    const seen: unknown[] = [];
    const h = createTestRuntime({
      registry: createStepRegistry([renderPdf]),
      handlers: {
        'docs.renderPdf': (ctx) => {
          if (ctx.resumed) {
            seen.push(ctx.resumed);
            return { output: { url: 'test://pdf' } };
          }
          if (ctx.dry) throw new FatalError('not in a dry run');
          return ctx.suspend({ timeoutSeconds: 60 }).wait;
        },
      },
    });
    const r = await h.runtime.test(def, {}, { tenantId: 't1', testMode: 'live' });
    expect(r.status).toBe('succeeded');
    expect(seen).toEqual([{ by: 'callback', payload: { test: true } }]);
  });
});
