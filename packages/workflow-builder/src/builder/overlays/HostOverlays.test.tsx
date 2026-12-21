import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../types';
import { leadRouting } from '../../test/fixtures';
import { loaded } from '../../test/lazy';

const renderBuilder = (props: Partial<React.ComponentProps<typeof WorkflowBuilder>> = {}) => {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} chrome="full" {...props} />);
  return { ref, ...utils };
};

const openMore = async (item: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
  await loaded();
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('publish', () => {
  it('is blocked by errors, each with Show', async () => {
    const def = leadRouting();
    def.nodes[2].settings = { subject: 'x' };
    const onPublish = vi.fn();
    const { ref } = renderBuilder({ definition: def, onPublish });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await loaded();
    const dialog = screen.getByRole('dialog', { name: 'Publish' });
    expect(within(dialog).getByRole('alert').textContent).toMatch(/Fix \d+ problems? before publishing/);
    expect(within(dialog).getByRole('button', { name: 'Publish' })).toHaveProperty('disabled', true);
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Show' })[0]);
    expect(onPublish).not.toHaveBeenCalled();
    expect(ref.current!.validate().some((i) => i.nodeId === 'email' && i.level === 'error')).toBe(true);
  });

  it('calls onPublish with the note and closes', async () => {
    const onPublish = vi.fn().mockResolvedValue({ version: 4 });
    renderBuilder({ onPublish, definition: { ...leadRouting(), version: 3 } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await loaded();
    const dialog = screen.getByRole('dialog', { name: 'Publish v4' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'What changed' }), { target: { value: '  Added a welcome email ' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }));
    });
    expect(onPublish).toHaveBeenCalledWith(expect.objectContaining({ id: 'wf_leads' }), { note: 'Added a welcome email', baseRevision: null });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByText('Published').length).toBeGreaterThan(0);
  });

  it('lists the steps waiting runs sit at that this version changes (VER-12)', async () => {
    const inFlight = vi.fn().mockResolvedValue([{ nodeId: 'email', change: 'changed', runs: 3, versions: [1] }]);
    renderBuilder({ onPublish: vi.fn(), inFlight });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await loaded();
    const dialog = screen.getByRole('dialog', { name: 'Publish' });
    expect(await within(dialog).findByText('“Welcome email” is changed here; 3 runs wait there')).toBeTruthy();
    expect(inFlight).toHaveBeenCalledWith(expect.objectContaining({ id: 'wf_leads' }), undefined);
  });

  it('stays open when the host rejects', async () => {
    const onPublish = vi.fn().mockRejectedValue(new Error('nope'));
    renderBuilder({ onPublish, onError: vi.fn() });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await loaded();
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Publish' }));
    });
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Couldn’t publish/)).toBeTruthy();
  });
});

describe('import and export', () => {
  const imported = {
    id: 'wf_other',
    schemaVersion: 1,
    name: 'From elsewhere',
    nodes: [
      { id: 'hook', type: 'trigger.webhook', name: 'Webhook', settings: { path: 'in' }, x: 0, y: 0 },
      { id: 'note', type: 'slack.message', name: 'Tell Slack', settings: { connection: 'c1', channel: '#x', text: 'hi' }, x: 0, y: 130 },
      { id: 'mark', type: 'util.set', name: 'Mark it', settings: { name: 'a', value: '1' }, x: 0, y: 260 },
    ],
    edges: [
      { id: 'a', from: 'hook', to: 'note' },
      { id: 'b', from: 'note', to: 'mark' },
    ],
  };

  it('refuses steps the account may not use, keeps the workflow ID, and is one undo step', async () => {
    const { ref } = renderBuilder({ allowedSteps: ['Triggers', 'Logic', 'Utilities', 'email.send'] });
    await openMore('Import JSON…');
    const dialog = screen.getByRole('dialog', { name: 'Import a workflow' });
    const box = within(dialog).getByRole('textbox', { name: 'Import a workflow' });
    fireEvent.change(box, { target: { value: '{ nope' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Check and import' }));
    expect(within(dialog).getByRole('status').textContent).toMatch(/isn’t valid JSON/);

    fireEvent.change(box, { target: { value: JSON.stringify(imported) } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Check and import' }));
    const def = ref.current!.getDefinition();
    expect(def.id).toBe('wf_leads');
    expect(def.name).toBe('From elsewhere');
    expect(def.nodes.map((n) => n.id)).toEqual(['hook', 'mark']);
    expect(def.edges).toEqual([]);
    expect(screen.getByText(/Removed steps that aren’t available here: Slack message/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition()).toEqual(leadRouting());
  });

  it('reports what migrating changed', async () => {
    renderBuilder();
    await openMore('Import JSON…');
    const old = { ...imported, schemaVersion: undefined, nodes: imported.nodes.slice(0, 1), edges: [] };
    fireEvent.change(screen.getByRole('textbox', { name: 'Import a workflow' }), { target: { value: JSON.stringify(old) } });
    fireEvent.click(screen.getByRole('button', { name: 'Check and import' }));
    expect(screen.getByText(/^Migrated:/)).toBeTruthy();
  });

  it('exports the JSON to copy or download', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderBuilder();
    await openMore('Export JSON');
    const dialog = screen.getByRole('dialog', { name: 'Export JSON' });
    const json = (within(dialog).getByRole('textbox') as HTMLTextAreaElement).value;
    expect(JSON.parse(json).id).toBe('wf_leads');
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Copy JSON' }));
    });
    expect(writeText).toHaveBeenCalledWith(json);
    await waitFor(() => expect(screen.getByText('Copied the JSON')).toBeTruthy());

    const createObjectURL = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Download wf_leads.json' }));
    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    expect(screen.getByText(/Exported wf_leads.json/)).toBeTruthy();
  });
});

describe('test input (TST-05)', () => {
  const CONTACT = {
    id: 'contact',
    version: '1',
    fields: [
      { id: 'f1', name: 'name', type: 'text', props: { label: 'Name' } },
      { id: 'f2', name: 'email', type: 'email', props: { label: 'Email' }, validation: [{ type: 'required' }] },
      { id: 'f3', name: 'teamSize', type: 'number', props: { label: 'Team size' } },
    ],
  };
  const formSchema = (id: string) => (id === 'contact' ? CONTACT : undefined);

  it('checks the input against the trigger’s schema as you type, warns without blocking, and saves only through the host', async () => {
    const onSampleInputChange = vi.fn();
    const onChange = vi.fn();
    const { ref } = renderBuilder({ formSchema, onSampleInputChange, onChange, sampleInput: { name: 'Ada', email: 'ada@acme.com', teamSize: 3 } });
    fireEvent.click(screen.getByRole('button', { name: 'Test input' }));
    await loaded();
    const dialog = screen.getByRole('dialog', { name: 'Test input' });
    const box = within(dialog).getByRole('textbox', { name: 'Test input' });
    // Input that fits says nothing.
    expect(within(dialog).getByRole('status').textContent).toBe('');

    fireEvent.change(box, { target: { value: '{ "name": "Ada", "teamSize": "lots" }' } });
    const status = within(dialog).getByRole('status');
    expect(status.textContent).toContain('Missing fields the trigger expects: email');
    expect(status.textContent).toContain('teamSize: should be number, not string');
    // A warning, not an error: partial input is still useful for testing.
    expect(box.getAttribute('aria-invalid')).toBe('false');
    expect(status.classList.contains('is-warn')).toBe(true);
    const apply = within(dialog).getByRole('button', { name: 'Use this input' });
    expect(apply).toHaveProperty('disabled', false);
    fireEvent.click(apply);
    expect(onSampleInputChange).toHaveBeenLastCalledWith({ name: 'Ada', teamSize: 'lots' });
    // The editor never saves it into the definition itself.
    expect(onChange).not.toHaveBeenCalled();
    expect(ref.current!.getDefinition()).toEqual(leadRouting());
  });
});
