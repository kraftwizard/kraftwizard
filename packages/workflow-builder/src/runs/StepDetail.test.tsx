/**
 * The Step tab's detail (INS-02): every retry with its error and wait,
 * secret and sensitive fields masked, and outputs stored by reference loaded
 * on demand through the host's `loadOutput`.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { REDACTED, type RunRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { createTestRuntime, fakeCredentials } from '../../../workflow-core/src/testing';
import { RunInspector } from './RunInspector';
import { INPUT, makeRuns, type TestRuns } from './test-records';

afterEach(cleanup);
let runs: TestRuns;
beforeAll(async () => {
  runs = await makeRuns();
});

// A made-up Stripe key, split so GitHub's secret scanning doesn't take it for a real one.
const SECRET = 'sk_' + 'live_9f8e7d6c5b4a';
const big: WorkflowDefinition = {
  id: 'wf_big',
  schemaVersion: 1,
  name: 'Big output',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {}, x: 0, y: 0 },
    { id: 'call', type: 'http.request', name: 'Fetch report', settings: { url: 'https://api.example.com', headers: 'Authorization: Bearer {{secrets.API_KEY}}' }, x: 0, y: 130 },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'call' }],
};

/** A run whose `call` step read a secret and returned it, with a phone number, in an output stored by reference (or inline, with the default cap). */
async function bigRun(inline = false) {
  const h = createTestRuntime({
    limits: inline ? {} : { inlineOutputBytes: 200 },
    credentials: fakeCredentials({ secrets: { t: { API_KEY: SECRET } } }),
    handlers: { 'http.request': (ctx) => ({ output: { auth: String(ctx.settings.headers), phone: '555-0100', report: 'x'.repeat(400) } }) },
  });
  const r = await h.runtime.start(big, {}, { tenantId: 't' });
  await h.settle();
  const run = (await h.runtime.get('t', r.id))!;
  /** What a host's loader does: read the stored output, which the runtime redacted. */
  const read = async ({ ref }: { ref: string }) => JSON.parse((await h.storage.getBlob('t', ref)) ?? 'null') as unknown;
  return { run, read };
}

const panel = () => within(screen.getByRole('tabpanel'));

describe('step detail (INS-02)', () => {
  it('shows every retry with its error and the wait before the next attempt', async () => {
    const at = (s: number) => new Date(Date.parse('2026-03-02T10:00:00Z') + s * 1000).toISOString();
    const run: RunRecord = {
      ...runs.succeeded,
      steps: {
        ...runs.succeeded.steps,
        email: {
          ...runs.succeeded.steps.email,
          attempts: [
            { startedAt: at(0), endedAt: at(1), error: { code: 'http.503', message: '503 Service Unavailable', retryable: true } },
            { startedAt: at(31), endedAt: at(32), error: { code: 'timeout', message: 'Timed out after 1 s', retryable: true } },
            { startedAt: at(92), endedAt: at(94) },
          ],
        },
      },
    };
    render(<RunInspector run={run} definition={runs.definition} stepId="email" />);
    await screen.findByText('Attempts');
    const items = panel().getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain('Attempt 1');
    expect(items[0].textContent).toContain('503 Service Unavailable');
    expect(items[0].textContent).toContain('retried after 30 s');
    expect(items[1].textContent).toContain('Timed out after 1 s');
    expect(items[1].textContent).toContain('retried after 1 min 0 s');
    expect(items[2].textContent).toContain('Succeeded');
    expect(items[2].textContent).toContain('2.0 s');
  });

  it('masks sensitive fields in a step’s input and output', async () => {
    render(<RunInspector run={runs.succeeded} definition={runs.definition} stepId="email" sensitive={['form.phone', 'email.messageId']} />);
    const input = (await screen.findByLabelText('Input')).textContent!;
    expect(input).toContain(INPUT.email);
    expect(input).not.toContain(INPUT.phone);
    expect(JSON.stringify(runs.succeeded.steps.email.output)).toContain('messageId');
    expect(panel().getByLabelText('Output').textContent).toContain('"messageId": "•••• personal data"');
  });

  it('never shows a secret a step read', async () => {
    const { run } = await bigRun(true);
    expect(run.steps.call.output).toBeDefined();
    const { container } = render(<RunInspector run={run} definition={big} stepId="call" />);
    expect((await screen.findByLabelText('Output')).textContent).toContain(`Bearer ${REDACTED}`);
    expect(container.textContent).not.toContain(SECRET);
  });

  it('keeps the note for an output stored by reference when the host has no loader', async () => {
    const { run } = await bigRun();
    expect(run.steps.call.outputRef).toBeTruthy();
    render(<RunInspector run={run} definition={big} stepId="call" />);
    expect(await screen.findByText(/too large to keep with the run/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load output' })).toBeNull();
  });

  it('loads an output stored by reference on demand, masked like a stored one, and keeps it across tabs', async () => {
    const { run, read } = await bigRun();
    const ref = run.steps.call.outputRef!;
    let resolve!: (v: unknown) => void;
    const loadOutput = vi.fn((req: { ref: string }) => new Promise((r) => (resolve = r)).then(() => read(req)));
    const { container } = render(<RunInspector run={run} definition={big} stepId="call" sensitive={['call.phone']} loadOutput={loadOutput} />);
    const button = await screen.findByRole('button', { name: 'Load output' });
    // On demand: nothing is fetched until it's asked for.
    expect(loadOutput).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(loadOutput).toHaveBeenCalledWith({ runId: run.id, stepId: 'call', ref, context: undefined });
    expect(panel().getByRole('status').textContent).toContain('Loading output…');
    await act(async () => resolve(undefined));
    const output = (await screen.findByLabelText('Output')).textContent!;
    expect(output).toContain('x'.repeat(400));
    expect(output).toContain(`Bearer ${REDACTED}`);
    expect(output).toContain('•••• personal data');
    expect(container.textContent).not.toContain(SECRET);
    expect(container.textContent).not.toContain('555-0100');

    fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Step' }));
    expect(panel().getByLabelText('Output').textContent).toContain('x'.repeat(400));
    expect(loadOutput).toHaveBeenCalledTimes(1);
  });

  it('shows a load that fails, with Try again', async () => {
    const { run, read } = await bigRun();
    const onError = vi.fn();
    const loadOutput = vi.fn().mockRejectedValueOnce(new Error('blob store unavailable')).mockImplementation(read);
    render(<RunInspector run={run} definition={big} stepId="call" loadOutput={loadOutput} onError={onError} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Load output' }));
    const alert = await waitFor(() => panel().getByRole('alert'));
    expect(alert.textContent).toContain('Couldn’t load this output.');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'loadOutput' }));
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect((await screen.findByLabelText('Output')).textContent).toContain('x'.repeat(400));
    expect(loadOutput).toHaveBeenCalledTimes(2);
  });
});
