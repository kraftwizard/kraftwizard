/** Log streaming per tenant (G-35): `streamEvents` sends only the tenants it is given. */
import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import type { WorkflowDefinition } from '../format/types';
import { memorySink, streamEvents } from '.';

const def: WorkflowDefinition = {
  id: 'wf_logs',
  schemaVersion: 1,
  name: 'Logs',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'v', type: 'util.set', settings: { name: 'x', value: '1' } },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'v' }],
};

async function streamed(tenants?: readonly string[] | ((tenantId: string) => boolean)) {
  const h = createTestRuntime();
  const sink = memorySink();
  const s = streamEvents(h.runtime, sink, { batchSize: 1000, flushMs: 10_000, ...(tenants ? { tenants } : {}) });
  for (const tenantId of ['tenant_a', 'tenant_b', 'tenant_c']) await h.runtime.start(def, {}, { tenantId });
  await h.settle();
  await s.stop();
  return [...new Set(sink.batches.flat().map((e) => e.tenantId))].sort();
}

describe('log streaming per tenant (G-35)', () => {
  it('streams every tenant without a filter', async () => {
    expect(await streamed()).toEqual(['tenant_a', 'tenant_b', 'tenant_c']);
  });

  it('streams only the listed tenants', async () => {
    expect(await streamed(['tenant_a', 'tenant_c'])).toEqual(['tenant_a', 'tenant_c']);
    expect(await streamed([])).toEqual([]);
  });

  it('streams only the tenants a function picks', async () => {
    expect(await streamed((tenantId) => tenantId === 'tenant_b')).toEqual(['tenant_b']);
  });
});
