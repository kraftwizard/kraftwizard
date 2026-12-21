/**
 * The editor's half of wave 4's core features: event lists from the
 * registry (CAT-05), typed outputs (CAT-13), End (FLW-05), re-auth flags
 * (TEN-04), the New connection dialog (CON-03) and flagged imports (AI-01).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createStepRegistry, type StepManifest, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { Connection, ConnectionsAdapter, WorkflowBuilderHandle, WorkflowBuilderProps } from './types';
import { connect } from '../editor/operations';
import { previewData, variables } from './inspector/data';
import { makeTranslate } from '../i18n';
import { leadRouting } from '../test/fixtures';
import { loaded } from '../test/lazy';

afterEach(cleanup);

const flow = (nodes: WorkflowDefinition['nodes'], edges: WorkflowDefinition['edges'] = []): WorkflowDefinition => ({ id: 'wf_f', schemaVersion: 1, name: 'Follow-ups', nodes, edges });

function setup(props: Partial<WorkflowBuilderProps> & { definition: WorkflowDefinition }) {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} {...props} />);
  const insp = () => within(screen.getByRole('complementary', { name: 'Step settings' }));
  const select = (id: string) => act(() => ref.current!.select(id));
  return { ref, insp, select, ...utils };
}

describe('App event lists (CAT-05)', () => {
  it('lists the events the host registered, when it gives no list of its own', async () => {
    const registry = createStepRegistry()
      .registerEvent({ type: 'deal.won', label: 'Deal won', payload: { type: 'object' } })
      .registerEvent({ type: 'deal.lost', label: 'Deal lost', payload: { type: 'object' } });
    const { insp, select } = setup({ registry, definition: flow([{ id: 'on', type: 'trigger.event', name: 'On a deal', settings: {}, x: 0, y: 0 }]) });
    select('on');
    const events = insp().getByRole('combobox', { name: /Event/ }) as HTMLSelectElement;
    expect([...events.options].map((o) => o.textContent)).toEqual(['', 'Deal won', 'Deal lost']);
    expect([...events.options].map((o) => o.value)).toEqual(['', 'deal.won', 'deal.lost']);
  });
});

describe('typed outputs (CAT-13)', () => {
  it('offers the keys Transform data builds, typed, to the steps after it', () => {
    const registry = createStepRegistry();
    const definition = flow(
      [
        { id: 'start', type: 'trigger.manual', name: 'Start', settings: {}, x: 0, y: 0 },
        { id: 'shape', type: 'util.transform', name: 'Shape', settings: { mapping: 'total: 5\nok: true\nwho: Hi {{start.name}}' }, x: 0, y: 130 },
        { id: 'tag', type: 'util.set', name: 'Tag', settings: { name: 'x', value: '' }, x: 0, y: 260 },
      ],
      [
        { id: 'e1', from: 'start', to: 'shape' },
        { id: 'e2', from: 'shape', to: 'tag' },
      ]
    );
    const data = previewData({ definition, registry, record: null, pins: {}, testInput: null });
    const vars = variables({ definition, registry, nodeId: 'tag', data, secrets: [], t: makeTranslate('en') }).filter((v) => v.group === 'shape');
    expect(vars.map((v) => [v.label, v.type])).toEqual([
      ['shape.total', 'number'],
      ['shape.ok', 'yesno'],
      ['shape.who', 'text'],
    ]);
  });
});

describe('End (FLW-05)', () => {
  const ended = () =>
    flow(
      [
        { id: 'start', type: 'trigger.manual', name: 'Start', settings: {}, x: 0, y: 0 },
        { id: 'end', type: 'flow.end', name: 'Done', settings: { status: 'succeeded' }, x: 0, y: 130 },
        { id: 'tag', type: 'util.set', name: 'Tag', settings: { name: 'x', value: '1' }, x: 200, y: 260 },
      ],
      [{ id: 'e1', from: 'start', to: 'end' }]
    );

  it('refuses any connection out of a step that finishes the run, the error one included', () => {
    const registry = createStepRegistry();
    expect(connect(ended(), registry, 'end', 'error', 'tag')).toEqual({ ok: false, reason: 'fromEnd', detail: 'end' });
    expect(connect(ended(), registry, 'start', 'out', 'tag').ok).toBe(true);
  });
});

/** A host step whose connection setting names no kind: its picker lists HTTP connections. */
const crm: StepManifest = {
  type: 'orbit.createTicket',
  version: 1,
  label: 'Create ticket',
  description: 'Opens a ticket in Orbit.',
  icon: 'plus',
  group: 'Actions',
  ports: [{ id: 'out', label: '' }],
  settings: [{ id: 'acct', name: 'account', type: 'connection', props: { label: 'Account' } }],
  output: { type: 'object' },
};

describe('connections that need re-authorising (TEN-04)', () => {
  it('flags every step that uses one, wherever its setting picks it', async () => {
    const registry = createStepRegistry().register(crm);
    const list = vi.fn(async (type: string): Promise<Connection[]> => (type === 'http' ? [{ id: 'c_orbit', label: 'Orbit', status: 'needs_reauth' }] : []));
    const definition = flow([
      { id: 'start', type: 'trigger.manual', name: 'Start', settings: {}, x: 0, y: 0 },
      { id: 'a', type: 'orbit.createTicket', name: 'Ticket A', settings: { account: 'c_orbit' }, x: 0, y: 130 },
      { id: 'b', type: 'orbit.createTicket', name: 'Ticket B', settings: { account: 'c_orbit' }, x: 200, y: 130 },
      { id: 'c', type: 'orbit.createTicket', name: 'Ticket C', settings: {}, x: 400, y: 130 },
    ]);
    const { container } = setup({ registry, definition, connections: { list } });
    const flagged = () => [...container.querySelectorAll('.kwwb-node')].filter((n) => n.querySelector('.kwwb-reauth')).map((n) => n.getAttribute('data-id'));
    await waitFor(() => expect(flagged()).toEqual(['a', 'b']));
    expect(list).toHaveBeenCalledWith('http', undefined);
  });
});

describe('New connection dialog (CON-03)', () => {
  const slack = () =>
    flow([
      { id: 'start', type: 'trigger.manual', name: 'Start', settings: {}, x: 0, y: 0 },
      { id: 'tell', type: 'slack.message', name: 'Tell sales', settings: { channel: '#sales', message: 'Hi' }, x: 0, y: 130 },
    ]);

  it('draws the fields of the schemes the connection type accepts, and gives the values to the host’s create', async () => {
    let made: Connection[] = [];
    const adapter: ConnectionsAdapter = {
      list: vi.fn(async () => made),
      create: vi.fn(async (c) => (made = [{ id: 'c_new', label: c.label }])[0]),
    };
    const { ref, insp, select } = setup({ definition: slack(), connections: adapter });
    select('tell');
    fireEvent.click(await insp().findByRole('button', { name: /New connection/ }));
    await loaded();
    const dialog = await screen.findByRole('dialog', { name: 'New connection' });
    const scheme = within(dialog).getByRole('combobox', { name: 'Sign in with' }) as HTMLSelectElement;
    // Slack takes OAuth 2 sign-in or a bearer token, as BUILT_IN_CONNECTIONS says.
    expect([...scheme.options].map((o) => o.textContent)).toEqual(['OAuth 2 (sign in)', 'Bearer token']);
    expect(within(dialog).getByRole('textbox', { name: /Client ID/ })).toBeTruthy();
    expect(within(dialog).getByText(/provider’s sign-in/)).toBeTruthy();

    fireEvent.change(scheme, { target: { value: 'bearer' } });
    const token = await waitFor(() => dialog.querySelector<HTMLInputElement>('input[type="password"]')!);
    expect(within(dialog).queryByRole('textbox', { name: /Client ID/ })).toBeNull();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Connection name/ }), { target: { value: 'Sales workspace' } });
    fireEvent.change(token, { target: { value: 'xoxb-secret' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Connect' }));

    await waitFor(() => expect(adapter.create).toHaveBeenCalledWith({ type: 'slack', auth: 'bearer', label: 'Sales workspace', values: { token: 'xoxb-secret' } }, undefined));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Only the connection's ID goes into the step (TEN-05).
    expect(ref.current!.getDefinition().nodes[1].settings!.connection).toBe('c_new');
    expect(JSON.stringify(ref.current!.getDefinition())).not.toContain('xoxb-secret');
  });

  it('leaves New connection to the host’s own flow when it has one', async () => {
    const onRequestConnection = vi.fn(async () => ({ id: 'c_host', label: 'From the host' }));
    const adapter: ConnectionsAdapter = { list: vi.fn(async () => []), create: vi.fn() };
    const { insp, select } = setup({ definition: slack(), connections: adapter, onRequestConnection });
    select('tell');
    fireEvent.click(await insp().findByRole('button', { name: /New connection/ }));
    await waitFor(() => expect(onRequestConnection).toHaveBeenCalled());
    expect(adapter.create).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'New connection' })).toBeNull();
  });
});

describe('importing an invalid definition (AI-01)', () => {
  const importJson = async (value: unknown) => {
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Import JSON…' }));
    await loaded();
    const dialog = screen.getByRole('dialog', { name: 'Import a workflow' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Import a workflow' }), { target: { value: JSON.stringify(value) } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Check and import' }));
    return dialog;
  };
  // A connection to a step the definition doesn't have, which loading would drop.
  const dangling = { ...leadRouting(), name: 'From a model', nodes: leadRouting().nodes.slice(0, 2), edges: [{ id: 'e1', from: 'form', to: 'check' }, { id: 'x1', from: 'check', to: 'nowhere', port: 'true' }] };

  it('shows its problems before loading it, and loads it only when asked', async () => {
    const { ref } = setup({ definition: leadRouting(), chrome: 'full' });
    const dialog = await importJson(dangling);
    const issues = within(dialog).getByRole('list', { name: 'The workflow has 1 problem:' });
    expect(issues.textContent).toMatch(/nowhere/);
    expect(ref.current!.getDefinition().name).toBe(leadRouting().name);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Import anyway' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(ref.current!.getDefinition().name).toBe('From a model');
  });

  it('loads a valid one at once', async () => {
    const { ref } = setup({ definition: leadRouting(), chrome: 'full' });
    await importJson({ ...leadRouting(), name: 'Valid' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(ref.current!.getDefinition().name).toBe('Valid');
  });
});
