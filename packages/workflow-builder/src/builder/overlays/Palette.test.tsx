/**
 * The command palette (G-38): Ctrl/⌘ K and `/` open it; it finds steps and
 * jumps to them, runs commands, opens panels and adds steps, offering only
 * what the features, the allowed steps, read-only and the permissions allow;
 * a combobox over a listbox, from the keyboard; in the editor's language.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle, WorkflowBuilderProps } from '../types';
import { leadRouting } from '../../test/fixtures';

afterEach(cleanup);

/** A lazily loaded dialog's first load, given time on a busy machine. */
const LOAD = { timeout: 5000 };

function setup(props: Partial<WorkflowBuilderProps> = {}) {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} {...props} />);
  const canvas = () => utils.container.querySelector<HTMLElement>('.kwwb-canvas')!;
  /** Opens the palette with Ctrl K from the canvas, and waits for it to load. */
  const open = async (key: Partial<KeyboardEventInit> = { key: 'k', ctrlKey: true }) => {
    act(() => canvas().focus());
    fireEvent.keyDown(canvas(), key);
    const dialog = await screen.findByRole('dialog', { name: 'Search and commands' }, LOAD);
    const input = within(dialog).getByRole('combobox', { name: 'Search steps and commands' }) as HTMLInputElement;
    await waitFor(() => expect(document.activeElement).toBe(input));
    return { dialog, input, type: (q: string) => fireEvent.change(input, { target: { value: q } }) };
  };
  const options = (dialog: HTMLElement) => within(dialog).queryAllByRole('option').map((o) => o.textContent);
  return { ref, open, options, canvas, ...utils };
}

describe('command palette (G-38)', () => {
  it('opens with Ctrl K and with /, but not while typing in a field', async () => {
    const { open, ref } = setup();
    const first = await open();
    fireEvent.keyDown(first.input, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search and commands' })).toBeNull());

    await open({ key: '/' });
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search and commands' })).toBeNull());

    // In the step's name field, / and Ctrl K are the field's.
    act(() => ref.current!.select('email'));
    const name = screen.getByRole('textbox', { name: 'Step name' });
    fireEvent.keyDown(name, { key: '/' });
    fireEvent.keyDown(name, { key: 'k', ctrlKey: true });
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    expect(screen.queryByRole('dialog', { name: 'Search and commands' })).toBeNull();
  });

  it('is a combobox over a grouped listbox, driven by the arrow keys', async () => {
    const { open } = setup();
    const { dialog, input } = await open();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const list = within(dialog).getByRole('listbox');
    expect(input.getAttribute('aria-controls')).toBe(list.id);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    // Groups named by their headings.
    const groups = within(list).getAllByRole('group');
    expect(groups.map((g) => g.getAttribute('aria-labelledby') && document.getElementById(g.getAttribute('aria-labelledby')!)?.textContent)).toEqual(['Steps on the canvas', 'Commands', 'Panels']);
    const opts = within(list).getAllByRole('option');
    expect(input.getAttribute('aria-activedescendant')).toBe(opts[0].id);
    expect(opts[0].getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.getAttribute('aria-activedescendant')).toBe(opts[1].id);
    expect(opts[1].getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    // Up from the first wraps to the last.
    expect(input.getAttribute('aria-activedescendant')).toBe(opts[opts.length - 1].id);
    // Tab stays in the dialog.
    const tab = fireEvent.keyDown(input, { key: 'Tab' });
    expect(tab).toBe(false);
  });

  it('finds steps by name, type or ID, and jumps to the one picked', async () => {
    const onSelect = vi.fn();
    const { open, options, ref, container } = setup({ onSelect });
    const { dialog, input, type } = await open();
    type('welcome');
    expect(options(dialog)[0]).toContain('Welcome email');
    type('logic.if');
    expect(options(dialog)[0]).toContain('Is it a company?');
    type('tag');
    expect(options(dialog)[0]).toContain('Mark as personal');
    // Every word must match.
    type('email welcome');
    expect(options(dialog).filter((o) => o?.includes('Welcome email'))).toHaveLength(1);
    type('email');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search and commands' })).toBeNull());
    expect(onSelect).toHaveBeenLastCalledWith('email');
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
    // Focus follows to the step.
    await waitFor(() => expect(document.activeElement).toBe(container.querySelector('.react-flow__node[data-id="email"]')));
  });

  it('says when nothing matches, and Escape clears the search before it closes', async () => {
    const { open, canvas } = setup();
    const { dialog, input, type } = await open();
    type('zzzz');
    expect(within(dialog).getByText('Nothing matches “zzzz”.')).toBeTruthy();
    expect(input.getAttribute('aria-activedescendant')).toBeNull();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('');
    expect(screen.getByRole('dialog', { name: 'Search and commands' })).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search and commands' })).toBeNull());
    // Focus goes back where it was.
    expect(document.activeElement).toBe(canvas());
  });

  it('runs editor commands: undo and redo, tidy, a test run and opening a panel', async () => {
    const onEvent = vi.fn();
    const { open, ref } = setup({ onEvent });
    act(() => ref.current!.select('email'));
    let p = await open();
    // Nothing to undo yet.
    p.type('undo');
    expect(within(p.dialog).queryByRole('option', { name: /^Undo/ })).toBeNull();
    fireEvent.keyDown(p.input, { key: 'Escape' });
    fireEvent.keyDown(p.input, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.change(screen.getByRole('textbox', { name: 'Step name' }), { target: { value: 'Say hello' } });
    p = await open();
    p.type('undo');
    fireEvent.click(within(p.dialog).getByRole('option', { name: /^Undo/ }));
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'email')!.name).toBe('Welcome email');
    p = await open();
    p.type('redo');
    fireEvent.keyDown(p.input, { key: 'Enter' });
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'email')!.name).toBe('Say hello');

    p = await open();
    p.type('tidy');
    fireEvent.keyDown(p.input, { key: 'Enter' });
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'email')!.x).not.toBe(-150);

    p = await open();
    p.type('outline');
    fireEvent.keyDown(p.input, { key: 'Enter' });
    expect(screen.getByRole('tab', { name: 'Outline' }).getAttribute('aria-selected')).toBe('true');

    p = await open();
    p.type('test run');
    fireEvent.keyDown(p.input, { key: 'Enter' });
    expect(onEvent).toHaveBeenCalledWith('run:start', { mode: 'dry', only: null });
    await waitFor(() => expect(onEvent).toHaveBeenCalledWith('run:end', expect.objectContaining({ status: 'succeeded' })));
  });

  it('adds a step by type, after the selected step, from the steps this account may use', async () => {
    const { open, options, ref } = setup({ allowedSteps: ['Triggers', 'logic.if', 'email.send', 'util.set', 'slack.message'] });
    act(() => ref.current!.select('email'));
    const { dialog, input, type } = await open();
    // Step types show once there's a search: they are many.
    expect(within(dialog).queryByText('Add a step')).toBeNull();
    type('slack');
    expect(within(dialog).getByText('Add a step')).toBeTruthy();
    expect(options(dialog)).toContainEqual(expect.stringContaining('Add “Slack message”'));
    type('http');
    expect(options(dialog).some((o) => o?.includes('HTTP request'))).toBe(false);
    // A second trigger isn't offered.
    type('webhook');
    expect(options(dialog).some((o) => /^Add “Webhook/.test(o ?? ''))).toBe(false);
    type('add slack');
    fireEvent.keyDown(input, { key: 'Enter' });
    const def = ref.current!.getDefinition();
    expect(def.nodes.map((n) => n.type)).toContain('slack.message');
    expect(def.edges.some((e) => e.from === 'email' && e.to === def.nodes[4].id)).toBe(true);
  });

  it('offers no edits in a read-only editor, but still finds and jumps to steps', async () => {
    const { open, options } = setup({ readOnly: true });
    const { dialog, type } = await open();
    const all = options(dialog).join('\n');
    for (const gone of ['Tidy up the layout', 'Paste steps', 'Add a note', 'Import JSON…', 'Save', 'Open Templates']) expect(all).not.toContain(gone);
    expect(all).toContain('Welcome email');
    expect(all).toContain('Export JSON');
    type('slack');
    expect(options(dialog).some((o) => o?.startsWith('Add'))).toBe(false);
  });

  it('follows the features and the permissions', async () => {
    const { open, options } = setup({ features: { autoLayout: false, importExport: false, notes: false, templates: false }, permissions: { test: false } });
    const { dialog } = await open();
    const all = options(dialog).join('\n');
    for (const gone of ['Tidy up the layout', 'Import JSON…', 'Export JSON', 'Add a note', 'Open Templates', 'Test run', 'Open Tests']) expect(all).not.toContain(gone);
    expect(all).toContain('Fit the workflow on screen');
  });

  it('opens the step’s Insert variable from the keyboard', async () => {
    const { open, ref } = setup();
    act(() => ref.current!.select('email'));
    const { input, type } = await open();
    type('insert variable');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByRole('dialog', { name: 'Insert variable' }, LOAD)).toBeTruthy();
  });

  it('is translated', async () => {
    const { open, canvas } = setup({ locale: 'es' });
    act(() => canvas().focus());
    fireEvent.keyDown(canvas(), { key: 'k', ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Buscar y comandos' }, LOAD);
    expect(within(dialog).getByRole('combobox', { name: 'Buscar pasos y comandos' })).toBeTruthy();
    expect(within(dialog).getByText('Comandos')).toBeTruthy();
    void open;
  });

  it('opens from its button on the rail', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Search and commands' }));
    expect(await screen.findByRole('dialog', { name: 'Search and commands' }, LOAD)).toBeTruthy();
  });
});
