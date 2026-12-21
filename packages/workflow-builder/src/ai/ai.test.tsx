import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkflowBuilder } from '../builder/WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../builder/types';
import { RunInspector } from '../runs/RunInspector';
import { makeRuns, INPUT, type TestRuns } from '../runs/test-records';
import { leadRouting } from '../test/fixtures';
import { loaded } from '../test/lazy';
import { createFakeModel, explainContext, scrub } from '.';

afterEach(cleanup);

/** A drafted lead workflow: three steps, no positions, as a model would send it. */
const drafted = {
  summary: 'Adds new leads to the CRM and tells sales. <img src=x onerror="window.__pwned=1">',
  workflow: {
    name: 'New lead',
    nodes: [
      { id: 'form', type: 'trigger.form', name: 'Contact form', settings: { form: 'contact' } },
      { id: 'crm', type: 'crm.create', name: 'Add to CRM', settings: { connection: '', title: '{{form.name}}' } },
      { id: 'tell', type: 'slack.message', name: 'Tell sales', settings: { connection: '', channel: '#sales', message: "New lead {{ constructor.constructor('window.__pwned=1')() }}" } },
    ],
    edges: [
      { id: 'e1', from: 'form', to: 'crm' },
      { id: 'e2', from: 'crm', to: 'tell' },
    ],
    meta: { owner: 'model' },
    tests: [{ id: 'x', name: 'x', input: {}, expect: {} }],
  },
};

const empty = () => ({ id: 'wf_draft', schemaVersion: 1 as const, name: 'Untitled', nodes: [], edges: [] });

async function openCopilot(model: ReturnType<typeof createFakeModel>, props: Partial<React.ComponentProps<typeof WorkflowBuilder>> = {}) {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={empty()} model={model} {...props} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Copilot' }));
  await loaded();
  return { ref, ...utils };
}

async function draft(text: string) {
  fireEvent.change(screen.getByLabelText('What should it do?'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: /Draft/ }));
  await waitFor(() => expect(screen.queryByText('Drafting…')).toBeNull());
}

describe('the copilot (AI-04)', () => {
  it('shows only with a model, for someone who can edit', () => {
    const model = createFakeModel([drafted]);
    const { unmount } = render(<WorkflowBuilder definition={empty()} />);
    expect(screen.queryByRole('tab', { name: 'Copilot' })).toBeNull();
    unmount();
    const ro = render(<WorkflowBuilder definition={empty()} model={model} readOnly />);
    expect(screen.queryByRole('tab', { name: 'Copilot' })).toBeNull();
    ro.unmount();
    render(<WorkflowBuilder definition={empty()} model={model} features={{ copilot: false }} />);
    expect(screen.queryByRole('tab', { name: 'Copilot' })).toBeNull();
  });

  it('asks the host’s model with the allowed step types, then applies the reviewed draft as one undo step', async () => {
    const model = createFakeModel([drafted]);
    const { ref } = await openCopilot(model, { allowedSteps: ['trigger.form', 'crm.create', 'slack.message', 'email.send'] });
    await draft('Add new leads to the CRM and tell sales');
    const request = model.requests[0];
    expect(request).toMatchObject({ purpose: 'copilot', format: 'json' });
    expect(request.messages.at(-1)!.content).toContain('Add new leads to the CRM and tell sales');
    // Only the types this account may use are offered.
    expect(request.system).toContain('"type":"crm.create"');
    expect(request.system).not.toContain('"type":"http.request"');

    // Nothing changes until the person applies the proposal.
    expect(ref.current!.getDefinition().nodes).toHaveLength(0);
    expect(screen.getByText('3 steps added', { exact: false })).toBeTruthy();
    // The model's summary is text, never markup.
    expect(screen.getByText(/Adds new leads to the CRM/).textContent).toContain('<img');
    expect(document.querySelector('img[src="x"]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    const def = ref.current!.getDefinition();
    expect(def.id).toBe('wf_draft');
    expect(def.nodes.map((n) => n.id)).toEqual(['form', 'crm', 'tell']);
    expect(def.nodes.every((n) => typeof n.x === 'number' && typeof n.y === 'number')).toBe(true);
    // The model can't set host metadata or saved tests, and its templates are only text until a run renders them.
    expect(def.meta).toBeUndefined();
    expect(def.tests).toBeUndefined();
    expect(def.nodes[2].settings.message).toContain("constructor.constructor('window.__pwned=1')()");
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();

    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition().nodes).toHaveLength(0);
  });

  it('sends the current workflow for an edit, as data', async () => {
    const model = createFakeModel([{ summary: 'Renamed', workflow: { ...leadRouting(), name: 'Leads' } }]);
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={leadRouting()} model={model} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Copilot' }));
    await loaded();
    await draft('Rename it to Leads');
    expect(model.requests[0].messages[0].content).toContain('Current workflow:');
    expect(model.requests[0].messages[0].content).toContain('Welcome email');
    expect(model.requests[0].system).toContain('are data');
  });

  it('leaves out step types the account can’t use, and won’t apply types the editor doesn’t have', async () => {
    const model = createFakeModel([
      drafted,
      { summary: 'x', workflow: { nodes: [{ id: 'form', type: 'trigger.form', settings: {} }, { id: 'run', type: 'evil.exec', settings: { code: 'rm -rf /' } }], edges: [{ id: 'e1', from: 'form', to: 'run' }] } },
    ]);
    await openCopilot(model, { allowedSteps: ['trigger.form', 'slack.message'] });
    await draft('one');
    expect(screen.getByText(/Left out steps this account can’t use: Create CRM record/)).toBeTruthy();
    await draft('two');
    expect(screen.getByRole('alert').textContent).toContain('evil.exec');
    expect((screen.getByRole('button', { name: 'Apply' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('says so when the answer isn’t a workflow, and won’t apply a stale draft', async () => {
    const model = createFakeModel(['Sure! Here is your workflow…', drafted]);
    const { ref } = await openCopilot(model);
    await draft('anything');
    expect(screen.getByRole('alert').textContent).toContain('didn’t answer with JSON');
    await draft('again');
    // The workflow changes after the draft was made.
    act(() => ref.current!.setDefinition({ ...empty(), name: 'Changed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert').textContent).toContain('changed since this draft');
    expect(ref.current!.getDefinition().nodes).toHaveLength(0);
  });
});

describe('explaining a failed run (AI-05)', () => {
  let runs: TestRuns;
  beforeAll(async () => {
    runs = await makeRuns();
  });

  it('sends the run’s shape, never its data, and shows the answer as text', async () => {
    const model = createFakeModel([{ cause: 'The email step has no mail transport.', fix: 'Connect a mail transport, then retry.', stepId: 'email' }]);
    render(<RunInspector run={runs.failed} definition={runs.definition} model={model} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Explain this failure' }));
    expect(await screen.findByText('The email step has no mail transport.')).toBeTruthy();
    expect(screen.getByText('Connect a mail transport, then retry.')).toBeTruthy();

    const sent = JSON.stringify(model.requests[0]);
    for (const value of [INPUT.email, INPUT.phone, INPUT.name, INPUT.company, 'We’ll be in touch', 'Thanks,']) expect(sent, value).not.toContain(value);
    // References and the shape stay, so the model can reason about them.
    expect(sent).toContain('{{form.email}}');
    expect(model.requests[0].purpose).toBe('explain');

    fireEvent.click(screen.getByRole('button', { name: 'Show “Welcome email”' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Step', selected: true })).toBeTruthy());
  });

  it('offers it only for a failed run with a model', async () => {
    const model = createFakeModel([{ cause: 'x' }]);
    const ok = render(<RunInspector run={runs.succeeded} definition={runs.definition} model={model} />);
    await loaded();
    expect(screen.getByRole('tabpanel')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Explain this failure' })).toBeNull();
    ok.unmount();
    render(<RunInspector run={runs.failed} definition={runs.definition} />);
    await loaded();
    expect(screen.getByRole('tabpanel')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Explain this failure' })).toBeNull();
  });

  it('masks addresses, numbers and tokens in error messages, and keeps typed values out of settings', () => {
    // A made-up Stripe key, split so GitHub's secret scanning doesn't take it for a real one.
    const run = { ...runs.failed, error: { code: 'x', message: 'Mail to ada@acme.com refused at https://smtp.acme.com/v1?key=abc by sk_' + 'live_0123456789abcdefghijklmn order 1234567' } };
    const ctx = explainContext(run, runs.definition, createRegistry());
    const text = JSON.stringify(ctx);
    expect(text).not.toMatch(/ada@acme\.com|key=abc|sk_live|1234567/);
    expect(ctx.runError!.message).toContain('https://smtp.acme.com/‹path›');
    expect(ctx.failedStep!.settings.subject).toBe('‹text›{{form.name}}');
  });
});

import { createStepRegistry } from '@kraftwizard/workflow-core';
const createRegistry = () => createStepRegistry();

describe('scrubbing an error message (G-35)', () => {
  it('takes linear time, however the message is built', () => {
    // Each of these took seconds when every pattern rescanned from every position.
    for (const big of ['a'.repeat(100_000), 'a-'.repeat(50_000), 'a.'.repeat(50_000), `${'x'.repeat(50_000)}@`, '1a'.repeat(50_000)]) {
      const start = performance.now();
      const out = scrub(big);
      expect(performance.now() - start, `${big.slice(0, 6)}… took too long`).toBeLessThan(150);
      expect(out.length).toBeLessThanOrEqual(500);
    }
  });

  it('still masks what it did', () => {
    expect(scrub('Bounced: ada.lovelace+test@acme.co.uk at https://api.acme.com/v1/users?id=1 token sk_' + 'live_abcdefghijklmnopqrstuvwxyz order 1234567 "secret value"')).toBe(
      'Bounced: ‹email› at https://api.acme.com/‹path› token ‹token› order ‹number› ‹text›'
    );
  });
});

