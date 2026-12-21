/**
 * The host's loaders and connections: "New connection" through
 * `onRequestConnection` and a connection that needs re-authorising flagged on
 * every step (LIB-08), the tenant context every loader receives (EMB-11),
 * the view-runs permission (EMB-07), and what each step's name says (EMB-27).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { Connection, WorkflowBuilderHandle, WorkflowBuilderProps } from './types';
import { leadRouting } from '../test/fixtures';
import { loaded } from '../test/lazy';

/** Two Slack steps on the same workspace. */
const twoSlack = (): WorkflowDefinition => {
  const d = leadRouting();
  d.nodes.push(
    { id: 'slack', type: 'slack.message', name: 'Tell sales', settings: { connection: 'c2', channel: '', message: 'New lead' }, x: -150, y: 390 },
    { id: 'slack2', type: 'slack.message', name: 'Tell support', settings: { connection: 'c2', channel: '', message: 'New lead' }, x: 150, y: 390 }
  );
  d.edges.push({ id: 'e4', from: 'email', to: 'slack' }, { id: 'e5', from: 'tag', to: 'slack2' });
  return d;
};

const CONTEXT = { tenantId: 't_acme', userId: 'u_ada' };

function setup(props: Partial<WorkflowBuilderProps> = {}) {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={twoSlack()} chrome="full" {...props} />);
  const insp = () => within(screen.getByRole('complementary', { name: 'Step settings' }));
  const select = (id: string | null) => act(() => ref.current!.select(id));
  const label = (id: string) => document.querySelector(`.react-flow__node[data-id="${id}"]`)?.getAttribute('aria-label') ?? '';
  return { ref, insp, select, label, ...utils };
}

afterEach(cleanup);

describe('connections (LIB-08)', () => {
  it('asks the host through onRequestConnection, lists again when it finishes, and stores only the ID', async () => {
    let made: Connection[] = [{ id: 'c1', label: 'Acme workspace' }];
    const list = vi.fn(async () => made);
    const onRequestConnection = vi.fn(async () => {
      made = [...made, { id: 'c9', label: 'New workspace' }];
      return { id: 'c9', label: 'New workspace' };
    });
    const { insp, select, ref } = setup({ connections: { list }, onRequestConnection, context: CONTEXT });
    select('slack');
    await insp().findByRole('option', { name: 'Acme workspace' });
    expect(list).toHaveBeenCalledWith('slack', CONTEXT);
    await act(async () => {
      fireEvent.click(insp().getByRole('button', { name: 'New connection' }));
    });
    expect(onRequestConnection).toHaveBeenCalledWith({ type: 'slack', stepId: 'slack', field: 'connection', context: CONTEXT });
    expect(list).toHaveBeenCalledTimes(2);
    await insp().findByRole('option', { name: 'New workspace' });
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'slack')!.settings.connection).toBe('c9');
  });

  it('waits for a sign-in that leaves the page, then takes the connection connectionReady gives', async () => {
    let made: Connection[] = [{ id: 'c1', label: 'Acme workspace' }];
    const list = vi.fn(async () => made);
    // The host's OAuth sign-in opens elsewhere: nothing to return yet, but it keeps the step and setting in its OAuth state.
    const request = vi.fn(async () => 'pending' as const);
    const { insp, select, ref } = setup({ connections: { list, request }, context: CONTEXT });
    select('slack');
    await insp().findByRole('option', { name: 'Acme workspace' });
    await act(async () => {
      fireEvent.click(insp().getByRole('button', { name: 'New connection' }));
    });
    expect(request).toHaveBeenCalledWith('slack', { stepId: 'slack', field: 'connection', context: CONTEXT });
    // Regression: `request` had to return the connection, so a sign-in that left the page could only return null.
    expect(await insp().findByText('Waiting for the sign-in to finish…')).toBeTruthy();
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'slack')!.settings.connection).toBe('c2');
    // Back from the sign-in.
    made = [...made, { id: 'c9', label: 'New workspace' }];
    expect(ref.current!.connectionReady({ stepId: 'slack', field: 'connection', connection: { id: 'c9', label: 'New workspace' } })).toBe(true);
    await insp().findByRole('option', { name: 'New workspace' });
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'slack')!.settings.connection).toBe('c9');
    expect(insp().queryByText('Waiting for the sign-in to finish…')).toBeNull();
  });

  it('takes a connection after a full-page redirect, by step alone, and ends a sign-in given up without changing the step', async () => {
    const { ref } = setup({ connections: { list: async () => [{ id: 'c1', label: 'Acme workspace' }] } });
    const slack = () => ref.current!.getDefinition().nodes.find((n) => n.id === 'slack')!.settings.connection;
    // No field given: the step's connection setting.
    act(() => void expect(ref.current!.connectionReady({ stepId: 'slack', connection: { id: 'c7', label: 'Back again' } })).toBe(true));
    expect(slack()).toBe('c7');
    act(() => void expect(ref.current!.connectionReady({ stepId: 'slack', connection: null })).toBe(true));
    expect(slack()).toBe('c7');
    // No such step, or a setting that isn't a connection.
    expect(ref.current!.connectionReady({ stepId: 'nope', connection: { id: 'c8', label: 'x' } })).toBe(false);
    expect(ref.current!.connectionReady({ stepId: 'slack', field: 'message', connection: { id: 'c8', label: 'x' } })).toBe(false);
  });

  it('lists again when the host’s flow ends with nothing to return', async () => {
    const list = vi.fn(async () => [{ id: 'c1', label: 'Acme workspace' }]);
    const { insp, select } = setup({ connections: { list }, onRequestConnection: () => undefined });
    select('slack');
    await insp().findByRole('option', { name: 'Acme workspace' });
    await act(async () => {
      fireEvent.click(insp().getByRole('button', { name: 'New connection' }));
    });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('flags every step that uses a connection needing re-authorising, on the canvas and in its name', async () => {
    const list = vi.fn(async () => [{ id: 'c2', label: 'Old workspace', status: 'needs_reauth' as const }]);
    const { label } = setup({ connections: { list } });
    await waitFor(() => expect(document.querySelectorAll('.kwwb-reauth')).toHaveLength(2));
    for (const id of ['slack', 'slack2']) expect(label(id)).toContain('Its connection “Old workspace” needs reconnecting');
    expect(label('email')).not.toContain('reconnecting');
    // One list per type, however many steps use it.
    expect(list).toHaveBeenCalledTimes(1);
  });
});

describe('host loaders get the tenant context (EMB-11)', () => {
  it('passes it to data sources, versions, templates and in-flight runs', async () => {
    const forms = vi.fn(async () => [{ label: 'Contact', value: 'contact' }]);
    const versions = vi.fn(async () => []);
    const templates = vi.fn(async () => [{ ...leadRouting(), id: 'tpl_1', name: 'Lead routing' }]);
    const inFlight = vi.fn(async () => []);
    const { select } = setup({ dataSources: { forms }, versions, templates, inFlight, onPublish: vi.fn(), context: CONTEXT });
    select('form');
    await waitFor(() => expect(forms).toHaveBeenCalledWith(expect.objectContaining({ stepType: 'trigger.form', context: CONTEXT })));
    // A panel asks its loader in an effect, which can run a moment after its
    // lazy chunk replaces the loading placeholder (Node 22 in CI saw no call
    // yet), so each of these waits for the call, as the publish check does.
    fireEvent.click(screen.getByRole('tab', { name: 'Versions' }));
    await loaded();
    await waitFor(() => expect(versions).toHaveBeenCalledWith(CONTEXT));
    fireEvent.click(screen.getByRole('tab', { name: 'Templates' }));
    await loaded();
    await waitFor(() => expect(templates).toHaveBeenCalledWith(CONTEXT));
    expect(await screen.findByText('Lead routing')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await loaded();
    await waitFor(() => expect(inFlight).toHaveBeenCalledWith(expect.objectContaining({ id: 'wf_leads' }), CONTEXT));
  });

  it('shows a template loader’s loading and error states, with Retry', async () => {
    let fail = true;
    const templates = vi.fn(async () => {
      if (fail) throw new Error('down');
      return [];
    });
    setup({ templates, onError: vi.fn() });
    fireEvent.click(screen.getByRole('tab', { name: 'Templates' }));
    await loaded();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Couldn’t load the templates/);
    fail = false;
    await act(async () => {
      fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    });
    expect(await screen.findByText('Your app hasn’t supplied any templates.')).toBeTruthy();
  });
});

describe('the view-runs permission (EMB-07)', () => {
  it('asks for no production runs when publishing without it', async () => {
    const inFlight = vi.fn(async () => []);
    setup({ inFlight, onPublish: vi.fn(), permissions: { viewRuns: false } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await loaded();
    expect(screen.getByRole('dialog', { name: 'Publish' })).toBeTruthy();
    expect(inFlight).not.toHaveBeenCalled();
  });
});

describe('what a step is called (EMB-27)', () => {
  it('names each step with its type, its place in run order and its branch', () => {
    const { label } = setup();
    expect(label('form')).toMatch(/^Contact form submitted, Form submitted\. Step 1 of 6/);
    expect(label('email')).toContain('Step 3 of 6. On the Yes branch of “Is it a company?”');
    expect(label('tag')).toContain('On the No branch of “Is it a company?”');
  });

  it('says when a step isn’t connected', () => {
    const d = twoSlack();
    d.edges = d.edges.filter((e) => e.to !== 'slack2');
    cleanup();
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={d} />);
    expect(document.querySelector('.react-flow__node[data-id="slack2"]')?.getAttribute('aria-label')).toContain('Not connected');
  });
});
