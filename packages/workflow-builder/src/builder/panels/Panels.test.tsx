import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { VersionInfo, WorkflowBuilderHandle } from '../types';
import { leadRouting } from '../../test/fixtures';
import { loaded } from '../../test/lazy';

const renderBuilder = (props: Partial<React.ComponentProps<typeof WorkflowBuilder>> = {}) => {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} {...props} />);
  return { ref, ...utils };
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const older = (): WorkflowDefinition => {
  const d = leadRouting();
  d.nodes = d.nodes.slice(0, 3).map((n) => (n.id === 'email' ? { ...n, name: 'Old welcome' } : n));
  d.edges = d.edges.slice(0, 2);
  return d;
};

const versionList = (): VersionInfo[] => [
  { version: 1, by: 'Sam', at: new Date(Date.now() - 3 * 86400_000).toISOString(), note: 'First cut', definition: older() },
  { version: 2, by: 'Ada', at: new Date(Date.now() - 3600_000).toISOString(), note: 'Personal branch', active: true, definition: leadRouting() },
];

const openPanel = async (name: string) => {
  fireEvent.click(screen.getByRole('tab', { name }));
  await loaded();
};

describe('versions', () => {
  it('loads, shows an error with retry, then the versions', async () => {
    let fail!: (e: Error) => void;
    const versions = vi
      .fn()
      .mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
      .mockResolvedValue(versionList());
    renderBuilder({ versions, onActivateVersion: vi.fn(), onError: vi.fn() });
    await openPanel('Versions');
    expect(screen.getByText('Loading versions…')).toBeTruthy();
    fail(new Error('down'));
    const err = await screen.findByRole('alert');
    expect(err.textContent).toContain('Couldn’t load versions.');
    await act(async () => {
      fireEvent.click(within(err).getByRole('button', { name: 'Try again' }));
    });
    const v2 = await screen.findByRole('group', { name: 'v2' });
    expect(within(v2).getByText('Active')).toBeTruthy();
    expect(within(v2).getByText('Personal branch')).toBeTruthy();
    expect(within(v2).getByText(/hour ago/).getAttribute('title')).toMatch(/UTC$/);
    expect(within(screen.getByRole('group', { name: 'v1' })).getByRole('button', { name: 'Roll back to this: v1' })).toBeTruthy();
    expect(versions).toHaveBeenCalledTimes(2);
  });

  it('compares a version with the draft, down to settings, and marks the changes on the canvas (VER-11)', async () => {
    const { container } = renderBuilder({ versions: async () => versionList() });
    await openPanel('Versions');
    fireEvent.click(await screen.findByRole('button', { name: 'Compare: v1' }));
    await loaded();
    const dialog = screen.getByRole('dialog', { name: 'Compare versions' });
    expect(within(within(dialog).getByRole('region', { name: 'Added' })).getByText('Mark as personal')).toBeTruthy();
    const changed = within(dialog).getByRole('region', { name: 'Changed' });
    expect(within(changed).getByText('name')).toBeTruthy();
    expect(within(changed).getByText('Old welcome')).toBeTruthy();
    expect(within(within(dialog).getByRole('region', { name: 'Connections' })).getByText(/Is it a company\? \(false\) → Mark as personal/)).toBeTruthy();
    // Two versions: v1 to v2 is the same change.
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'To' }), { target: { value: '2' } });
    expect(within(dialog).getByRole('region', { name: 'Added' })).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'To' }), { target: { value: 'draft' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show on the canvas' }));
    expect(screen.getByText('Changes since v1: 1 added, 1 changed, 0 removed')).toBeTruthy();
    expect(container.querySelector('.react-flow__node[data-id="tag"] .is-diff-added')).not.toBeNull();
    expect(container.querySelector('.react-flow__node[data-id="email"] .is-diff-changed')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop comparing' }));
    expect(container.querySelector('.is-diff-added')).toBeNull();
  });

  it('promotes a version to another environment (VER-15)', async () => {
    const onPromote = vi.fn().mockResolvedValue(undefined);
    const environments = [
      { id: 'dev', label: 'Development' },
      { id: 'staging', label: 'Staging' },
      { id: 'prod', label: 'Production' },
    ];
    renderBuilder({ versions: async () => versionList(), environments, environment: 'staging', onPromote });
    await openPanel('Versions');
    expect(await screen.findByText('Environment: Staging')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Promote to Staging: v2' })).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Promote to Production: v2' }));
    });
    expect(onPromote).toHaveBeenCalledWith(expect.objectContaining({ version: 2 }), 'prod');
    expect(screen.getAllByText('Promoted v2').length).toBeGreaterThan(0);
  });

  it('shows the empty state', async () => {
    renderBuilder({ versions: async () => [] });
    await openPanel('Versions');
    expect(await screen.findByText('Nothing published yet.')).toBeTruthy();
  });

  it('views a version read-only, then goes back to the draft', async () => {
    const { ref, container } = renderBuilder({ versions: async () => versionList() });
    await openPanel('Versions');
    const v1 = await screen.findByRole('group', { name: 'v1' });
    fireEvent.click(within(v1).getByRole('button', { name: 'View v1' }));
    expect(screen.getByText(/Viewing v1/)).toBeTruthy();
    expect(container.querySelectorAll('.kwwb-node')).toHaveLength(3);
    expect(screen.getByText('Old welcome')).toBeTruthy();
    expect(container.querySelector('.kwwb.kwwb-readonly')).toBeTruthy();
    // No edits and no test runs while viewing.
    act(() => ref.current!.select('email'));
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
    let record: unknown = 'x';
    await act(async () => {
      record = await ref.current!.testRun('dry');
    });
    expect(record).toBeNull();

    // From the banner (the panel offers it too).
    fireEvent.click(screen.getAllByRole('button', { name: 'Back to the draft' })[0]);
    expect(container.querySelectorAll('.kwwb-node')).toHaveLength(4);
    expect(container.querySelector('.kwwb.kwwb-readonly')).toBeNull();
  });

  it('restores a version as the draft, keeping the workflow ID, as one undo step', async () => {
    const onRestoreVersion = vi.fn();
    const list = versionList();
    list[0].definition = { ...older(), id: 'wf_somewhere_else' };
    const { ref } = renderBuilder({ versions: async () => list, onRestoreVersion });
    await openPanel('Versions');
    fireEvent.click(within(await screen.findByRole('group', { name: 'v1' })).getByRole('button', { name: 'Restore as draft: v1' }));
    const def = ref.current!.getDefinition();
    expect(def.id).toBe('wf_leads');
    expect(def.nodes.map((n) => n.name)).toContain('Old welcome');
    expect(onRestoreVersion).toHaveBeenCalledWith(list[0]);
    expect(ref.current!.isDirty()).toBe(true);
    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
  });

  it('makes a version active, reloads, and shows a host rejection', async () => {
    const versions = vi.fn(async () => versionList());
    const onActivateVersion = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Not allowed today'));
    const onDeactivateVersion = vi.fn().mockResolvedValue(undefined);
    renderBuilder({ versions, onActivateVersion, onDeactivateVersion, onError: vi.fn() });
    await openPanel('Versions');
    const v1 = await screen.findByRole('group', { name: 'v1' });
    await act(async () => {
      fireEvent.click(within(v1).getByRole('button', { name: 'Roll back to this: v1' }));
    });
    expect(onActivateVersion).toHaveBeenCalledWith(expect.objectContaining({ version: 1 }));
    await waitFor(() => expect(versions).toHaveBeenCalledTimes(2));
    expect(screen.getAllByText(/v1 is now active/).length).toBeGreaterThan(0);

    await act(async () => {
      fireEvent.click(within(await screen.findByRole('group', { name: 'v1' })).getByRole('button', { name: 'Roll back to this: v1' }));
    });
    expect(within(screen.getByRole('group', { name: 'v1' })).getByRole('alert').textContent).toContain('Not allowed today');

    await act(async () => {
      fireEvent.click(within(screen.getByRole('group', { name: 'v2' })).getByRole('button', { name: 'Deactivate: v2' }));
    });
    expect(onDeactivateVersion).toHaveBeenCalledWith(expect.objectContaining({ version: 2 }));
  });

  it('hides Make active without the publish permission', async () => {
    renderBuilder({ versions: async () => versionList(), onActivateVersion: vi.fn(), permissions: { publish: false } });
    await openPanel('Versions');
    const v1 = await screen.findByRole('group', { name: 'v1' });
    expect(within(v1).queryByRole('button', { name: /Roll back/ })).toBeNull();
  });
});

describe('templates', () => {
  const welcome = (): WorkflowDefinition => ({
    id: 'tpl_welcome',
    schemaVersion: 1,
    name: 'Welcome new signups',
    description: 'Email everyone who signs up.',
    nodes: [
      { id: 'hook', type: 'trigger.webhook', name: 'Signup', settings: { path: 'signup' }, x: 0, y: 0 },
      { id: 'mark', type: 'util.set', name: 'Mark welcomed', settings: { name: 'w', value: '1' }, x: 0, y: 130 },
    ],
    edges: [{ id: 'e', from: 'hook', to: 'mark' }],
  });
  const slacky = (): WorkflowDefinition => ({
    id: 'tpl_slack',
    schemaVersion: 1,
    name: 'Ping Slack',
    nodes: [
      { id: 'hook', type: 'trigger.webhook', settings: { path: 'x' }, x: 0, y: 0 },
      { id: 's', type: 'slack.message', settings: {}, x: 0, y: 130 },
    ],
    edges: [{ id: 'e', from: 'hook', to: 's' }],
  });

  it('shows the empty state without templates', async () => {
    renderBuilder();
    await openPanel('Templates');
    expect(screen.getByText('Your app hasn’t supplied any templates.')).toBeTruthy();
  });

  it('replaces the canvas after confirming, keeping the ID, as one undo step', async () => {
    const { ref, container } = renderBuilder({ templates: [welcome()] });
    await openPanel('Templates');
    const card = screen.getByRole('button', { name: /Welcome new signups/ });
    expect(card.querySelector('svg rect')).toBeTruthy();
    expect(within(card).getByText('2 steps')).toBeTruthy();
    fireEvent.click(card);
    const ask = screen.getByRole('group', { name: 'Replace this workflow?' });
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);

    fireEvent.click(card);
    fireEvent.click(within(screen.getByRole('group', { name: 'Replace this workflow?' })).getByRole('button', { name: 'Use template' }));
    const def = ref.current!.getDefinition();
    expect(def.id).toBe('wf_leads');
    expect(def.name).toBe('Welcome new signups');
    expect(container.querySelectorAll('.kwwb-node')).toHaveLength(2);
    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition()).toEqual(leadRouting());
  });

  it('flags templates that use steps the account may not use', async () => {
    const { ref } = renderBuilder({ templates: [slacky()], allowedSteps: ['Triggers', 'Logic', 'Utilities', 'email.send'] });
    await openPanel('Templates');
    const card = screen.getByRole('button', { name: /Ping Slack/ });
    expect(card.getAttribute('aria-disabled')).toBe('true');
    expect(within(card).getByText('Not available')).toBeTruthy();
    fireEvent.click(card);
    expect(screen.queryByRole('group', { name: 'Replace this workflow?' })).toBeNull();
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
  });
});

describe('settings', () => {
  it('draws the core settings and the host’s fields as one form of the forms renderer, loading undo into it (CNV-18)', async () => {
    const { ref } = renderBuilder({ workflowFields: [{ id: 'owner', name: 'owner', type: 'text', label: 'Owner', props: { label: 'Owner' } }] });
    await openPanel('Settings');
    const owner = await screen.findByLabelText(/Owner/);
    const root = owner.closest('.kwf-root');
    expect(root).not.toBeNull();
    for (const label of ['Name', 'Description', 'Time zone', 'Default retries', 'Run timeout', 'When a run fails']) {
      const control = screen.getByLabelText(label);
      expect(control.closest('.kwf-field'), label).not.toBeNull();
      expect(control.closest('.kwf-root'), label).toBe(root);
    }
    expect(screen.getByLabelText('When a run fails').closest('.kwwb-mono')).not.toBeNull();
    const name = screen.getByLabelText('Name') as HTMLInputElement;
    expect(name.value).toBe('Route new leads');
    // Typing is one undo step, and undo loads into the form.
    fireEvent.change(name, { target: { value: 'Route leads' } });
    fireEvent.change(name, { target: { value: 'Route leads v2' } });
    expect(ref.current!.getDefinition().name).toBe('Route leads v2');
    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition().name).toBe('Route new leads');
    await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Route new leads'));
  });

  it('edits the workflow’s name, time zone, retries, timeout and error path', async () => {
    const onChange = vi.fn();
    const { ref } = renderBuilder({ onChange });
    await openPanel('Settings');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Route leads v2' } });
    expect(ref.current!.getDefinition().name).toBe('Route leads v2');

    const tz = screen.getByLabelText('Time zone');
    fireEvent.change(tz, { target: { value: 'Mars/Olympus' } });
    expect(tz.getAttribute('aria-invalid')).toBe('true');
    expect(ref.current!.getDefinition().settings?.timezone).toBeUndefined();
    fireEvent.change(tz, { target: { value: 'Europe/London' } });
    expect(ref.current!.getDefinition().settings?.timezone).toBe('Europe/London');

    fireEvent.change(screen.getByLabelText('Default retries'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Run timeout'), { target: { value: '600' } });
    fireEvent.change(screen.getByLabelText('When a run fails'), { target: { value: 'wf_alert' } });
    expect(ref.current!.getDefinition().settings).toEqual({ timezone: 'Europe/London', retries: 2, limits: { activeSeconds: 600 }, errorPath: { workflowId: 'wf_alert' } });

    fireEvent.change(screen.getByLabelText('When a run fails'), { target: { value: '' } });
    expect(ref.current!.getDefinition().settings?.errorPath).toBeUndefined();
  });

  it('edits the working hours delays and timeouts in working time count in (FLW-13)', async () => {
    const { ref } = renderBuilder();
    await openPanel('Settings');
    const cal = document.querySelector('[data-role="wf-calendar"]') as HTMLElement;
    fireEvent.click(within(cal).getByRole('button', { name: 'Sat' }));
    fireEvent.change(within(cal).getByLabelText('To'), { target: { value: '18:00' } });
    fireEvent.change(within(cal).getByLabelText('Days off'), { target: { value: '2026-12-25\n2026-12-26' } });
    expect(ref.current!.getDefinition().settings?.calendar).toEqual({ days: [1, 2, 3, 4, 5, 6], hours: { start: '09:00', end: '18:00' }, holidays: ['2026-12-25', '2026-12-26'] });
    expect(ref.current!.getDefinition().requires).toEqual(['businessCalendars']);
    fireEvent.change(within(cal).getByLabelText('From'), { target: { value: '19:00' } });
    expect(within(cal).getByRole('alert').textContent).toMatch(/end after they start/);
  });

  it('edits flow control: priority, a throttle, batching and step limits (RUN-35)', async () => {
    const { ref } = renderBuilder();
    await openPanel('Settings');
    const flow = document.querySelector('[data-role="wf-flow"]') as HTMLElement;
    fireEvent.change(within(flow).getByLabelText('Priority'), { target: { value: 'high' } });
    fireEvent.change(within(flow).getByLabelText('Runs'), { target: { value: '5' } });
    fireEvent.change(within(flow).getByLabelText('Seconds'), { target: { value: '60' } });
    fireEvent.change(within(flow).getAllByLabelText('Per key')[0], { target: { value: '{{form.email}}' } });
    fireEvent.click(within(flow).getByRole('button', { name: 'Add a step limit' }));
    fireEvent.change(within(flow).getByLabelText('Connection ID or provider'), { target: { value: 'slack' } });
    expect(ref.current!.getDefinition().settings?.flow).toEqual({ priority: 'high', throttle: { limit: 5, seconds: 60, key: '{{form.email}}' }, steps: [{ provider: 'slack', limit: 10, seconds: 60 }] });
    expect(ref.current!.getDefinition().requires).toEqual(['flowControl']);
    fireEvent.change(within(flow).getByLabelText('Debounce seconds'), { target: { value: '30' } });
    fireEvent.change(within(flow).getByLabelText('Triggers'), { target: { value: '10' } });
    fireEvent.change(within(flow).getByLabelText('Batch seconds'), { target: { value: '60' } });
    expect(within(flow).getByRole('alert').textContent).toMatch(/can’t be used together/);
    fireEvent.click(within(flow).getByRole('button', { name: 'Remove' }));
    fireEvent.change(within(flow).getByLabelText('Priority'), { target: { value: 'normal' } });
    expect(ref.current!.getDefinition().settings?.flow?.priority).toBeUndefined();
    expect(ref.current!.getDefinition().settings?.flow?.steps).toBeUndefined();
  });

  it('renders the host’s workflow fields into settings.host', async () => {
    const { ref } = renderBuilder({ workflowFields: [{ id: 'owner', name: 'owner', type: 'text', label: 'Owner', props: { label: 'Owner' } }] });
    await openPanel('Settings');
    const owner = await screen.findByLabelText(/Owner/);
    fireEvent.change(owner, { target: { value: 'ops@acme.com' } });
    await waitFor(() => expect(ref.current!.getDefinition().settings?.host).toEqual({ owner: 'ops@acme.com' }));
  });

  it('is read-only without the edit permission', async () => {
    const { ref } = renderBuilder({ permissions: { edit: false } });
    await openPanel('Settings');
    const name = screen.getByLabelText('Name');
    expect(name.hasAttribute('readonly')).toBe(true);
    expect(screen.getByLabelText('Default retries')).toHaveProperty('disabled', true);
    fireEvent.change(name, { target: { value: 'x' } });
    expect(ref.current!.getDefinition().name).toBe('Route new leads');
  });
});
