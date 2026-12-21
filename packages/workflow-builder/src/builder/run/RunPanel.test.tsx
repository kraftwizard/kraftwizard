import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { FatalError, createStepRegistry, type RunRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle, WorkflowBuilderProps } from '../types';
import { leadRouting } from '../../test/fixtures';
import { loaded } from '../../test/lazy';
import { trimTo } from './testRun';
import { logRows } from './RunPanel';

const input = { company: 'Acme', email: 'a@acme.com', name: 'Ada' };

const renderBuilder = (props: Partial<React.ComponentProps<typeof WorkflowBuilder>> = {}) => {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} sampleInput={input} {...props} />);
  return { ref, ...utils };
};

const approvals = (): WorkflowDefinition => ({
  id: 'wf_approve',
  schemaVersion: 1,
  name: 'Approve spend',
  nodes: [
    { id: 'form', type: 'trigger.form', name: 'Request submitted', settings: { form: 'spend', skipTests: true }, x: 0, y: 0 },
    { id: 'ask', type: 'approval.request', name: 'Ask the manager', settings: { approver: 'boss@acme.com', message: 'OK?' }, x: 0, y: 130 },
    { id: 'yes', type: 'util.set', name: 'Mark approved', settings: { name: 'ok', value: 'yes' }, x: -150, y: 260 },
    { id: 'no', type: 'util.set', name: 'Mark rejected', settings: { name: 'ok', value: 'no' }, x: 0, y: 260 },
    { id: 'late', type: 'util.set', name: 'Mark expired', settings: { name: 'ok', value: 'late' }, x: 150, y: 260 },
  ],
  edges: [
    { id: 'e1', from: 'form', to: 'ask' },
    { id: 'e2', from: 'ask', to: 'yes', port: 'approved' },
    { id: 'e3', from: 'ask', to: 'no', port: 'rejected' },
    { id: 'e4', from: 'ask', to: 'late', port: 'expired' },
  ],
});

const run = async (ref: React.RefObject<WorkflowBuilderHandle | null>, mode: 'dry' | 'live' = 'dry') => {
  let record: RunRecord | null = null;
  await act(async () => {
    record = await ref.current!.testRun(mode);
  });
  return record as RunRecord | null;
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('trimTo', () => {
  const registry = createStepRegistry();

  it('keeps the step and what runs before it', () => {
    const d = trimTo(leadRouting(), registry, 'email')!;
    expect(d.nodes.map((n) => n.id).sort()).toEqual(['check', 'email', 'form']);
    expect(d.edges.map((e) => e.id).sort()).toEqual(['e1', 'e2']);
    expect(d.id).toBe('wf_leads');
  });

  it('refuses a step the trigger doesn’t reach', () => {
    const def = leadRouting();
    def.nodes.push({ id: 'loose', type: 'util.set', settings: { name: 'x', value: '1' } });
    expect(trimTo(def, registry, 'loose')).toBeNull();
    expect(trimTo(def, registry, 'nope')).toBeNull();
  });

  it('keeps the whole body of a For each that runs before the step', () => {
    const def: WorkflowDefinition = {
      id: 'wf_loop',
      schemaVersion: 1,
      name: 'Loop',
      nodes: [
        { id: 'hook', type: 'trigger.webhook', settings: { path: 'x' } },
        { id: 'each', type: 'logic.loop', settings: { items: '{{hook.body.items}}' } },
        { id: 'inner', type: 'util.set', settings: { name: 'a', value: '1' } },
        { id: 'after', type: 'util.set', settings: { name: 'b', value: '2' } },
        { id: 'later', type: 'util.set', settings: { name: 'c', value: '3' } },
      ],
      edges: [
        { id: 'a', from: 'hook', to: 'each' },
        { id: 'b', from: 'each', to: 'inner', port: 'each' },
        { id: 'c', from: 'each', to: 'after', port: 'done' },
        { id: 'd', from: 'after', to: 'later' },
      ],
    };
    expect(trimTo(def, registry, 'after')!.nodes.map((n) => n.id).sort()).toEqual(['after', 'each', 'hook', 'inner']);
  });
});

describe('logRows', () => {
  it('builds one row per step from the log while running', () => {
    const rows = logRows({
      record: null,
      log: [
        { nodeId: 'a', status: 'started', at: 1 },
        { nodeId: 'a', status: 'succeeded', at: 2 },
        { nodeId: 'b', status: 'started', at: 3 },
        { nodeId: 'b', status: 'retry', at: 4, message: 'Rate limited' },
      ],
    });
    expect(rows.map((r) => [r.nodeId, r.status, r.retries])).toEqual([
      ['a', 'success', 0],
      ['b', 'retry', 1],
    ]);
  });
});

describe('test-run panel', () => {
  it('lists each step after a dry run; selecting a row selects the step', async () => {
    const onSelect = vi.fn();
    const { ref, container } = renderBuilder({ onSelect });
    const record = await run(ref);
    expect(record!.status).toBe('succeeded');
    const panel = screen.getByRole('region', { name: 'Test run' });
    expect(within(panel).getByText('Passed')).toBeTruthy();
    expect(within(panel).getByText('Simulated')).toBeTruthy();
    expect(within(panel).getByText(/4 steps/)).toBeTruthy();
    const log = within(panel).getByRole('log');
    const rows = log.querySelectorAll('.kwwb-line');
    // In the order they ran: the branch not taken is skipped as soon as the If decides.
    expect([...rows].map((r) => r.getAttribute('data-step'))).toEqual(['form', 'check', 'tag', 'email']);
    expect(log.querySelector('[data-step="tag"]')!.classList.contains('is-skipped')).toBe(true);
    expect(within(log).getByText('Took Yes')).toBeTruthy();
    fireEvent.click(within(log).getByRole('button', { name: /^Welcome email/ }));
    expect(onSelect).toHaveBeenLastCalledWith('email');
    expect(container.querySelector('.kwwb-node.is-sel')?.getAttribute('data-id')).toBe('email');
    // The result is announced politely.
    expect(container.querySelector('.kwwb > .kw-sr-only[aria-live="polite"]')!.textContent).toMatch(/Succeeded/);
    // The panel folds away.
    const toggle = within(panel).getByRole('button', { name: 'Test run', expanded: true });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('“Test this step” runs only the step, on the test input, and stops after it (TST-02)', async () => {
    const onEvent = vi.fn();
    renderBuilder({ onEvent });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Test Is it a company?' }));
    });
    await waitFor(() => expect(onEvent).toHaveBeenCalledWith('run:end', expect.anything()));
    const record = onEvent.mock.calls.find(([n]) => n === 'run:end')![1] as RunRecord;
    expect(Object.keys(record.steps).sort()).toEqual(['check', 'form']);
    // Nothing before it runs: the trigger hands over the test input, and the step runs once.
    expect(record.input).toEqual(input);
    expect(record.steps.check.attempts).toHaveLength(1);
    expect(record.status).toBe('succeeded');
    expect(screen.getByText('Up to “Is it a company?”', { exact: false })).toBeTruthy();
  });

  it('runs the outcome chosen for an approval', async () => {
    const { ref } = renderBuilder({ definition: approvals(), sampleInput: {} });
    let record = await run(ref);
    expect(record!.steps.yes.status).toBe('succeeded');
    expect(record!.steps.no.status).toBe('skipped');

    fireEvent.click(screen.getByRole('button', { name: /^Outcomes/ }));
    await loaded();
    const dialog = screen.getByRole('dialog', { name: 'Outcomes for this test' });
    const group = within(dialog).getByRole('radiogroup', { name: 'Ask the manager' });
    expect(within(group).getByRole('radio', { name: 'Approved' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(within(group).getByRole('radio', { name: 'Rejected' }));
    expect(within(group).getByRole('radio', { name: 'Rejected' }).getAttribute('aria-checked')).toBe('true');
    // Arrow keys move the choice, like a native radio group.
    fireEvent.keyDown(within(group).getByRole('radio', { name: 'Rejected' }), { key: 'ArrowRight' });
    expect(within(group).getByRole('radio', { name: /Expired/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(within(group).getByRole('radio', { name: /Expired/ }), { key: 'ArrowLeft' });

    record = await run(ref);
    expect(record!.steps.ask.port).toBe('rejected');
    expect(record!.steps.no.status).toBe('succeeded');
    expect(record!.steps.yes.status).toBe('skipped');
    expect(screen.getByRole('button', { name: /^Outcomes · 1/ })).toBeTruthy();
  });

  it('asks a manual start’s input form for the test input, in place of the JSON box (CAT-04)', async () => {
    const def = leadRouting();
    const fields = [
      { name: 'company', type: 'text', props: { label: 'Company', required: true } },
      { name: 'seats', type: 'number', props: { label: 'Seats', min: 1 } },
    ];
    def.nodes[0] = { id: 'form', type: 'trigger.manual', name: 'Start', settings: { form: { fields } }, x: 0, y: 0 };
    const onSampleInputChange = vi.fn();
    const { ref } = renderBuilder({ definition: def, sampleInput: undefined, onSampleInputChange });
    // With no input yet, a run starts with answers that pass the form.
    expect((await run(ref))!.input).toEqual({ company: 'Sample answer', seats: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Test input' }));
    const dialog = await screen.findByRole('dialog', { name: 'Test input' });
    expect(within(dialog).queryByRole('textbox', { name: 'Test input' })).toBeNull();
    const company = within(dialog).getByRole('textbox', { name: /Company/ });
    // The renderer checks the answers as the runtime will: a required field left empty stays in the dialog.
    fireEvent.change(company, { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use this input' }));
    expect(await within(dialog).findByText(/required/i)).toBeTruthy();
    expect(onSampleInputChange).not.toHaveBeenCalled();
    fireEvent.change(company, { target: { value: 'Acme' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use this input' }));
    await waitFor(() => expect(onSampleInputChange).toHaveBeenLastCalledWith(expect.objectContaining({ company: 'Acme' })));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await run(ref))!.input).toMatchObject({ company: 'Acme', seats: 1 });
  });

  it('edits the test input, refusing JSON that doesn’t parse', async () => {
    const onSampleInputChange = vi.fn();
    const { ref } = renderBuilder({ onSampleInputChange });
    fireEvent.click(screen.getByRole('button', { name: 'Test input' }));
    await loaded();
    const dialog = screen.getByRole('dialog', { name: 'Test input' });
    const box = within(dialog).getByRole('textbox', { name: 'Test input' });
    expect(JSON.parse((box as HTMLTextAreaElement).value)).toEqual(input);
    expect(within(dialog).getByRole('button', { name: 'Back to the sample' })).toHaveProperty('disabled', true);

    fireEvent.change(box, { target: { value: '{ "company": ' } });
    expect(within(dialog).getByRole('status').textContent).toMatch(/isn’t valid JSON/);
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(within(dialog).getByRole('button', { name: 'Use this input' })).toHaveProperty('disabled', true);

    fireEvent.change(box, { target: { value: '{ "company": "", "email": "b@b.com" }' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use this input' }));
    expect(onSampleInputChange).toHaveBeenLastCalledWith({ company: '', email: 'b@b.com' });
    expect(screen.queryByRole('dialog')).toBeNull();

    const record = await run(ref);
    expect(record!.input).toEqual({ company: '', email: 'b@b.com' });
    expect(record!.steps.tag.status).toBe('succeeded');

    fireEvent.click(screen.getByRole('button', { name: 'Test input' }));
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the sample' }));
    expect(onSampleInputChange).toHaveBeenLastCalledWith(null);
    expect((await run(ref))!.input).toEqual(input);
  });

  it('asks once before a live run, then sends the request to the host', async () => {
    const onTestRun = vi.fn(async (req: { definition: WorkflowDefinition }, _ctx: { onEvent: unknown; signal: AbortSignal }) => ({ id: 'run_live', status: 'succeeded', testMode: 'live', steps: {}, definition: req.definition }) as unknown as RunRecord);
    const { ref } = renderBuilder({ onTestRun });

    // Cancel: nothing runs.
    let pending!: Promise<RunRecord | null>;
    act(() => {
      pending = ref.current!.testRun('live');
    });
    const dialog = await screen.findByRole('dialog', { name: 'Send real messages?' });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(await pending).toBeNull();
    });
    expect(onTestRun).not.toHaveBeenCalled();

    act(() => {
      pending = ref.current!.testRun('live');
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Run it live' }));
      await pending;
    });
    expect(onTestRun).toHaveBeenCalledTimes(1);
    expect(onTestRun.mock.calls[0][0]).toEqual({ definition: expect.objectContaining({ id: 'wf_leads' }), input, outcomes: {}, pins: {}, mode: 'live', breakpoints: [] });
    expect(onTestRun.mock.calls[0][1]).toEqual({ onEvent: expect.any(Function), signal: expect.any(AbortSignal) });

    // Asked once only.
    await run(ref, 'live');
    expect(onTestRun).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Live')).toBeTruthy();
  });

  it('cancels a live run: the signal aborts and the result is dropped', async () => {
    let signal!: AbortSignal;
    let finish!: (r: RunRecord) => void;
    const onTestRun = vi.fn((_req: unknown, ctx: { signal: AbortSignal; onEvent: (e: never) => void }) => {
      signal = ctx.signal;
      ctx.onEvent({ type: 'step.started', nodeId: 'form', data: {} } as never);
      return new Promise<RunRecord>((res) => (finish = res));
    });
    const { ref } = renderBuilder({ onTestRun });
    let pending!: Promise<RunRecord | null>;
    act(() => {
      pending = ref.current!.testRun('live');
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Run it live' }));
    });
    const panel = screen.getByRole('region', { name: 'Test run' });
    expect(panel.querySelector('[data-step="form"]')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Cancel' }));
    expect(signal.aborted).toBe(true);
    await act(async () => {
      finish({ id: 'late', status: 'succeeded', steps: {} } as unknown as RunRecord);
      expect(await pending).toBeNull();
    });
    expect(within(panel).getByText('Test run cancelled')).toBeTruthy();
  });

  it('shows why a run couldn’t start', async () => {
    const def = leadRouting();
    def.nodes[2].settings = {};
    const { ref } = renderBuilder({ definition: def, onError: vi.fn() });
    expect(await run(ref)).toBeNull();
    const panel = screen.getByRole('region', { name: 'Test run' });
    expect(within(panel).getByText('Failed')).toBeTruthy();
    expect(within(panel).getByText(/problem/)).toBeTruthy();
  });
});

describe('breakpoints and saved tests (TST-12, TST-13)', () => {
  it('pauses a dry test run before a step with a breakpoint, then continues or stops', async () => {
    const { ref, container } = renderBuilder();
    fireEvent.click(screen.getByRole('button', { name: 'Pause test runs before “Welcome email”' }));
    expect(container.querySelector('.react-flow__node[data-id="email"] .kwwb-bp')).not.toBeNull();
    let record = await run(ref);
    expect(record!.status).toBe('paused');
    expect(record!.steps.email).toBeUndefined();
    expect(screen.getByText('Paused before “Welcome email”')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    });
    await waitFor(() => expect(screen.queryByText('Paused before “Welcome email”')).toBeNull());
    record = await run(ref);
    expect(record!.status).toBe('paused');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    });
    await waitFor(() => expect(screen.queryByText(/Paused before/)).toBeNull());
  });

  it('saves the last test run as a case, runs the cases, and blocks publishing when one fails', async () => {
    const onPublish = vi.fn().mockResolvedValue({ version: 2 });
    const { ref } = renderBuilder({ chrome: 'full', onPublish, requireTestCases: true });
    await run(ref);
    fireEvent.click(screen.getByRole('tab', { name: 'Tests' }));
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Save the last test run' }));
    const saved = ref.current!.getDefinition().tests!;
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ name: 'Case 1', input, expect: { status: 'succeeded', ran: expect.arrayContaining(['form', 'check', 'email']), skipped: ['tag'] } });
    expect(ref.current!.getDefinition().requires).toBeUndefined();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Run all' }));
    });
    expect(await screen.findByText('Passes')).toBeTruthy();
    // Make the company check fail, so a different branch runs.
    act(() =>
      ref.current!.setDefinition({ ...ref.current!.getDefinition(), nodes: ref.current!.getDefinition().nodes.map((n) => (n.id === 'check' ? { ...n, settings: { logic: 'all', conditions: [{ left: '{{form.company}}', op: 'empty', right: '' }] } } : n)) })
    );
    await act(async () => {
      await ref.current!.publish();
    });
    expect(onPublish).not.toHaveBeenCalled();
    expect(await screen.findByText('Fails')).toBeTruthy();
    expect(screen.getByText('“email” didn’t run')).toBeTruthy();
  });
});

describe('run log (TST-09)', () => {
  it('gives each retry its own line with its error and wait, live and from the record', () => {
    const live = logRows({
      record: null,
      log: [
        { nodeId: 'b', status: 'started', at: 3 },
        { nodeId: 'b', status: 'retry', at: 4, message: 'Rate limited', wait: 2000 },
      ],
    });
    expect(live[0].retryLines).toEqual([{ attempt: 1, at: 4, message: 'Rate limited', wait: 2000 }]);

    const at = (s: number) => new Date(Date.UTC(2026, 0, 1, 9, 0, s)).toISOString();
    const done = logRows({
      log: [],
      record: {
        id: 'run_1',
        status: 'failed',
        steps: {
          b: {
            status: 'failed',
            attempts: [
              { startedAt: at(0), endedAt: at(1), error: { code: 'x', message: 'Timed out', retryable: true } },
              { startedAt: at(5), endedAt: at(6), error: { code: 'x', message: 'Timed out again', retryable: true } },
            ],
          },
        },
      } as unknown as RunRecord,
    });
    expect(done[0].retryLines).toEqual([{ attempt: 1, at: Date.parse(at(1)), message: 'Timed out', code: 'x', wait: 4000 }]);
    expect(done[0].message).toBe('Timed out again');
  });

  const failing =
    (field?: string) =>
    async (req: { definition: WorkflowDefinition }, ctx: { onEvent: (e: { type: string; nodeId?: string; data?: Record<string, unknown> }) => void }) => {
      const at = (s: number) => new Date(Date.UTC(2026, 0, 1, 9, 0, s)).toISOString();
      ctx.onEvent({ type: 'step.started', nodeId: 'email', data: {} });
      ctx.onEvent({ type: 'step.failed', nodeId: 'email', data: { attempt: 1, error: { code: 'x', message: 'Rate limited' }, willRetry: true, retryInMs: 2000 } });
      ctx.onEvent({ type: 'step.failed', nodeId: 'email', data: { attempt: 2, error: { code: 'x', message: 'No subject', ...(field ? { field } : {}) }, willRetry: false } });
      return {
        id: 'run_live',
        status: 'failed',
        testMode: 'live',
        startedAt: at(0),
        endedAt: at(9),
        definition: req.definition,
        error: { nodeId: 'email', code: 'x', message: 'No subject' },
        steps: {
          email: {
            status: 'failed',
            attempts: [
              { startedAt: at(0), endedAt: at(1), error: { code: 'x', message: 'Rate limited', retryable: true } },
              { startedAt: at(3), endedAt: at(4), error: { code: 'x', message: 'No subject', retryable: false, ...(field ? { field } : {}) } },
            ],
          },
        },
      } as unknown as RunRecord;
    };

  const liveRun = async (ref: React.RefObject<WorkflowBuilderHandle | null>) => {
    let pending!: Promise<RunRecord | null>;
    act(() => {
      pending = ref.current!.testRun('live');
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Run it live' }));
      await pending;
    });
  };

  it('shows a retry as a warning line under its step, with its error and wait', async () => {
    const { ref } = renderBuilder({ onTestRun: vi.fn(failing()) as unknown as WorkflowBuilderProps['onTestRun'] });
    await liveRun(ref);
    const log = screen.getByRole('log');
    const lines = [...log.querySelectorAll('.kwwb-line')];
    const step = lines.findIndex((l) => l.getAttribute('data-step') === 'email');
    const retry = lines[step + 1];
    expect(retry.classList.contains('is-warning')).toBe(true);
    expect(retry.textContent).toContain('Attempt 1');
    expect(retry.textContent).toContain('Rate limited');
    // The wait the engine announced, rather than the gap a test run doesn't sit through.
    expect(retry.textContent).toContain('retried after 2.0 s');
    expect(retry.querySelector('time')!.textContent).not.toBe('');
  });

  it('links Fix it to the error’s field', async () => {
    const { ref } = renderBuilder({ onTestRun: vi.fn(failing('subject')) as unknown as WorkflowBuilderProps['onTestRun'] });
    await liveRun(ref);
    fireEvent.click(screen.getByRole('button', { name: 'Fix it: Welcome email' }));
    const insp = within(screen.getByRole('complementary', { name: 'Step settings' }));
    const subject = insp.getByRole('combobox', { name: 'Subject' });
    await waitFor(() => expect(document.activeElement).toBe(subject));
  });

  it('else links Fix it to the field of the step’s first problem', async () => {
    const def = leadRouting();
    def.nodes[2].settings = { to: '{{form.email}}', body: 'Hi' };
    const { ref } = renderBuilder({ definition: def, onTestRun: vi.fn(failing()) as unknown as WorkflowBuilderProps['onTestRun'] });
    await liveRun(ref);
    fireEvent.click(screen.getByRole('button', { name: 'Fix it: Welcome email' }));
    const insp = within(screen.getByRole('complementary', { name: 'Step settings' }));
    const subject = insp.getByRole('combobox', { name: 'Subject' });
    await waitFor(() => expect(document.activeElement).toBe(subject));
  });

  // A dry run whose email step fails on a setting the runtime names (TST-09) and by a code (EMB-21).
  const badSubject = {
    'email.send': () => {
      throw new FatalError('There’s no one to send to', { code: 'email.to', field: 'subject' });
    },
  };

  it('links Fix it to the field the runtime names, in a dry run', async () => {
    const { ref } = renderBuilder({ samples: badSubject });
    expect((await run(ref))?.status).toBe('failed');
    fireEvent.click(screen.getByRole('button', { name: 'Fix it: Welcome email' }));
    const insp = within(screen.getByRole('complementary', { name: 'Step settings' }));
    const subject = insp.getByRole('combobox', { name: 'Subject' });
    await waitFor(() => expect(document.activeElement).toBe(subject));
  });

  it('offers Fix it beside the step’s error in Input / Output, to the field the runtime names', async () => {
    const { ref } = renderBuilder({ samples: badSubject });
    await run(ref);
    act(() => ref.current!.select('email'));
    const insp = within(screen.getByRole('complementary', { name: 'Step settings' }));
    fireEvent.click(insp.getByRole('tab', { name: 'Input / Output' }));
    // Input / Output loads with its first use.
    fireEvent.click(within(await insp.findByRole('alert')).getByRole('button', { name: 'Fix it' }));
    const subject = await insp.findByRole('combobox', { name: 'Subject' });
    await waitFor(() => expect(document.activeElement).toBe(subject));
  });
});

describe('run errors in the editor’s language (EMB-21)', () => {
  it('shows a step’s error in the log by its code, with the message as written on hover', async () => {
    const { ref } = renderBuilder({ locale: 'es', samples: {
        'email.send': () => {
          throw new FatalError('There’s no one to send to', { code: 'email.to' });
        },
      },
    });
    await run(ref);
    const line = screen.getByRole('log').querySelector('.kwwb-line[data-step="email"] .kwwb-line-msg')!;
    await waitFor(() => expect(line.textContent).toBe('No hay nadie a quien enviarlo'));
    expect(line.getAttribute('title')).toBe('There’s no one to send to');
  });

  it('shows why a run couldn’t start by its code', async () => {
    const def = leadRouting();
    def.nodes[0] = { id: 'form', type: 'trigger.manual', name: 'Start', settings: { form: { fields: [{ name: 'company', type: 'text', props: { label: 'Company', required: true } }] } }, x: 0, y: 0 };
    const { ref } = renderBuilder({ locale: 'es', definition: def, sampleInput: {} });
    await run(ref);
    const log = screen.getByRole('log');
    await waitFor(() => expect(log.textContent).toContain('La entrada no encaja con lo que pide el disparador'));
  });
});
