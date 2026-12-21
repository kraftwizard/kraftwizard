import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createStepRegistry, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { prepareImport } from '../ai';

const registry = createStepRegistry();
const current: WorkflowDefinition = { id: 'wf_here', schemaVersion: 1, name: 'Here', version: 7, meta: { owner: 'host' }, nodes: [], edges: [] };
const json = (o: object) => JSON.stringify({ schemaVersion: 1, name: 'Pasted', nodes: [], edges: [], ...o });

describe('prepareImport, headless', () => {
  it('keeps the current workflow’s ID, version and host metadata', () => {
    const { definition } = prepareImport(json({ id: 'other', version: 1, meta: { owner: 'pasted' }, nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }] }), { registry, allowed: null, current });
    expect(definition).toMatchObject({ id: 'wf_here', version: 7, meta: { owner: 'host' }, name: 'Pasted' });
  });

  it('leaves out steps this account may not use, with their connections, and their errors', () => {
    const pasted = json({
      nodes: [
        { id: 'start', type: 'trigger.manual', settings: {} },
        { id: 'call', type: 'http.request', settings: {} },
        { id: 'mail', type: 'email.send', settings: { to: 'a@example.com', subject: 'Hi', body: 'Hello' } },
      ],
      edges: [{ id: 'e1', from: 'start', to: 'call' }, { id: 'e2', from: 'call', to: 'mail' }],
    });
    const r = prepareImport(pasted, { registry, allowed: new Set(['trigger.manual', 'email.send']), current });
    expect(r.definition.nodes.map((n) => n.id)).toEqual(['start', 'mail']);
    expect(r.definition.edges).toEqual([]);
    expect(r.refused).toEqual(['HTTP request']);
    expect(r.issues.filter((i) => i.nodeId === 'call')).toEqual([]);
  });

  it('keeps unknown types for the checks to flag, and says what makes it invalid', () => {
    const r = prepareImport(json({ nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }, { id: 'x', type: 'made.up', settings: {} }], edges: [{ id: 'e1', from: 'start', to: 'gone' }] }), { registry, allowed: null, current });
    expect(r.definition.nodes.map((n) => n.type)).toContain('made.up');
    expect(r.issues.length).toBeGreaterThan(0);
  });

  it('refuses what isn’t a workflow, with words for the person', () => {
    expect(() => prepareImport('[]', { registry, allowed: null, current })).toThrow(/Expected a workflow/);
    expect(() => prepareImport('{', { registry, allowed: null, current })).toThrow();
  });

  it('imports nothing that needs React, so a server can run it', () => {
    const source = readFileSync(join(import.meta.dirname, 'prepareImport.ts'), 'utf8');
    expect([...source.matchAll(/from '([^']+)'/g)].map((m) => m[1])).toEqual(['@kraftwizard/workflow-core']);
  });
});
