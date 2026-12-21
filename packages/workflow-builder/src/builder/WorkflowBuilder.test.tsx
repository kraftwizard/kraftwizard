import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';
import { leadRouting } from '../test/fixtures';

const renderBuilder = (props: Partial<React.ComponentProps<typeof WorkflowBuilder>> = {}) => {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} {...props} />);
  return { ref, ...utils };
};

afterEach(cleanup);

describe('<WorkflowBuilder>', () => {
  it('renders every step on the canvas inside a scoped root', () => {
    const { container } = renderBuilder();
    expect(container.firstElementChild?.classList.contains('kw-root')).toBe(true);
    for (const name of ['Contact form submitted', 'Is it a company?', 'Welcome email', 'Mark as personal']) expect(screen.getByText(name)).toBeTruthy();
    expect(container.querySelectorAll('.kwwb-node')).toHaveLength(4);
  });

  it('keeps React Flow’s attribution (Q8)', () => {
    const { container } = renderBuilder();
    expect(container.querySelector('.react-flow__attribution a')?.getAttribute('href')).toContain('reactflow.dev');
  });

  it('adds a step from the library after the selected step, as one undo step', () => {
    const onChange = vi.fn();
    const { ref } = renderBuilder({ onChange });
    act(() => ref.current!.select('email'));
    fireEvent.click(screen.getByRole('tab', { name: 'Steps' }));
    fireEvent.click(screen.getByRole('button', { name: /Slack message/ }));
    const def = ref.current!.getDefinition();
    expect(def.nodes).toHaveLength(5);
    expect(def.edges.some((e) => e.from === 'email' && e.to === 'slack')).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
  });

  it('hides steps the account may not use, and says how many (LIB-03)', () => {
    renderBuilder({ allowedSteps: ['Triggers', 'Logic', 'Utilities'] });
    fireEvent.click(screen.getByRole('tab', { name: 'Steps' }));
    expect(screen.queryByRole('button', { name: /Slack message/ })).toBeNull();
    expect(screen.getByText(/steps aren’t available in this workspace/)).toBeTruthy();
  });

  it('counts problems in the toolbar, and Show selects the step', async () => {
    const def = leadRouting();
    def.nodes[2].settings = { subject: 'x' };
    const { ref } = renderBuilder({ definition: def });
    const status = screen.getByRole('button', { name: /needs attention/ });
    fireEvent.click(status);
    // The list loads with its first use.
    const dialog = await screen.findByRole('dialog', { name: 'Problems' });
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Show' })[0]);
    expect(ref.current!.validate().some((i) => i.nodeId === 'email')).toBe(true);
  });

  it('is read-only without the edit permission', () => {
    const { ref } = renderBuilder({ permissions: { edit: false } });
    expect(screen.getByText(/Read-only/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Steps' }));
    const slack = screen.getByRole('button', { name: /Slack message/ });
    expect(slack.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(slack);
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
  });

  it('runs a dry test run and reports the run (TST-01)', async () => {
    const events: string[] = [];
    const { ref } = renderBuilder({ sampleInput: { company: 'Acme', email: 'a@acme.com', name: 'Ada' }, onEvent: (n) => events.push(n) });
    let record: Awaited<ReturnType<WorkflowBuilderHandle['testRun']>> = null;
    await act(async () => {
      record = await ref.current!.testRun('dry');
    });
    expect(record!.status).toBe('succeeded');
    expect(record!.steps.email.status).toBe('succeeded');
    expect(record!.steps.tag.status).toBe('skipped');
    expect(events).toContain('run:start');
    expect(events).toContain('run:end');
  });

  it('reports a host validate rule that throws through onError, and keeps working', () => {
    const onError = vi.fn();
    renderBuilder({
      onError,
      validate: () => {
        throw new Error('host bug');
      },
    });
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'validate' }));
    expect(screen.getByText('Welcome email')).toBeTruthy();
  });

  it('saves through onSave and shows a conflict when someone else saved first', async () => {
    const onSave = vi.fn().mockRejectedValueOnce({ conflict: true, by: 'Sam', at: new Date().toISOString(), theirs: leadRouting(), revision: 9 }).mockResolvedValueOnce({ revision: 10 });
    const { ref } = renderBuilder({ chrome: 'full', onSave, revision: 8 });
    act(() => ref.current!.select('email'));
    fireEvent.keyDown(document.querySelector('.kwwb')!, { key: 'Delete' });
    expect(ref.current!.isDirty()).toBe(true);
    await act(async () => {
      await ref.current!.save();
    });
    expect(onSave).toHaveBeenLastCalledWith(expect.anything(), { baseRevision: 8, force: false });
    expect(screen.getByRole('alert').textContent).toContain('Sam saved');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Keep mine and save' }));
    });
    expect(onSave).toHaveBeenLastCalledWith(expect.anything(), { baseRevision: 8, force: true });
    expect(ref.current!.isDirty()).toBe(false);
  });

  it('keeps an edit made while a save is in flight unsaved, and saves it next (G-06)', async () => {
    let resolve!: (v: { revision: number }) => void;
    const onSave = vi
      .fn()
      .mockImplementationOnce(() => new Promise((r) => (resolve = r)))
      .mockResolvedValueOnce({ revision: 3 });
    const { ref, container } = renderBuilder({ onSave, revision: 1 });
    act(() => ref.current!.select('tag'));
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
    let saving!: Promise<boolean>;
    act(() => {
      saving = ref.current!.save();
    });
    // Edited after the save was sent: the host got the definition without this.
    act(() => ref.current!.select('email'));
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
    await act(async () => {
      resolve({ revision: 2 });
      await saving;
    });
    expect(onSave.mock.calls[0][0].nodes.map((n: { id: string }) => n.id)).toEqual(['form', 'check', 'email']);
    expect(ref.current!.isDirty()).toBe(true);
    await act(async () => {
      await ref.current!.save();
    });
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ nodes: [expect.objectContaining({ id: 'form' }), expect.objectContaining({ id: 'check' })] }), { baseRevision: 2, force: false });
    expect(ref.current!.isDirty()).toBe(false);
  });

  it('keeps an edit made while a publish is in flight unsaved (G-06)', async () => {
    let resolve!: (v: { version: number; revision: number }) => void;
    const onPublish = vi.fn(() => new Promise<{ version: number; revision: number }>((r) => (resolve = r)));
    const { ref, container } = renderBuilder({ onPublish, revision: 1 });
    act(() => ref.current!.select('tag'));
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
    let publishing!: Promise<boolean>;
    act(() => {
      publishing = ref.current!.publish();
    });
    act(() => ref.current!.select('email'));
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
    await act(async () => {
      resolve({ version: 1, revision: 2 });
      await publishing;
    });
    expect(ref.current!.isDirty()).toBe(true);
  });

  it('drops a save or publish result that comes back after setDefinition loaded another definition (G-06)', async () => {
    const pending: Array<(v: { revision: string; version?: number }) => void> = [];
    const onSave = vi.fn(() => new Promise<{ revision: string }>((r) => pending.push(r)));
    const onPublish = vi.fn(() => new Promise<{ revision: string; version: number }>((r) => pending.push(r as (v: { revision: string; version?: number }) => void)));
    const onDirtyChange = vi.fn();
    const { ref, container } = renderBuilder({ onSave, onPublish, onDirtyChange, revision: 'r1' });
    for (const send of [() => ref.current!.save(), () => ref.current!.publish()]) {
      act(() => ref.current!.select('tag'));
      fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
      let sent!: Promise<boolean>;
      act(() => {
        sent = send();
      });
      // Another workflow loads while the old one saves; then the host edits it.
      act(() => ref.current!.setDefinition({ ...leadRouting(), id: 'wf_other' }, { revision: 'other-1' }));
      act(() => ref.current!.select('tag'));
      fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
      await act(async () => {
        pending.shift()!({ revision: 'r2', version: 1 });
        expect(await sent).toBe(false);
      });
      expect(ref.current!.isDirty()).toBe(true);
      act(() => ref.current!.setDefinition(leadRouting(), { revision: 'r1' }));
    }
    // The loaded definition's revision stands, not the old save's.
    act(() => ref.current!.setDefinition({ ...leadRouting(), id: 'wf_other' }, { revision: 'other-1' }));
    act(() => ref.current!.select('tag'));
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
    let last!: Promise<boolean>;
    act(() => {
      last = ref.current!.save();
    });
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'wf_other' }), { baseRevision: 'other-1', force: false });
    await act(async () => {
      pending.shift()!({ revision: 'other-2' });
      expect(await last).toBe(true);
    });
    expect(ref.current!.isDirty()).toBe(false);
  });

  it('selects a step when it is clicked on the canvas, and clears it on the pane', () => {
    // Regression: React Flow reports clicks on controlled nodes as changes the canvas ignored, so nothing was selected.
    const onSelect = vi.fn();
    const { container } = renderBuilder({ onSelect });
    fireEvent.click(container.querySelector('.react-flow__node[data-id="email"]')!);
    expect(onSelect).toHaveBeenLastCalledWith('email');
    expect(container.querySelector('.kwwb-node[data-id="email"]')?.classList.contains('is-sel')).toBe(true);
    fireEvent.click(container.querySelector('.react-flow__pane')!);
    expect(container.querySelector('.kwwb-node.is-sel')).toBeNull();
  });

  it('re-themes the accent’s shades and focus ring with the accent prop (EMB-13)', () => {
    // Regression: only --kw-accent changed; its soft and line shades and the focus ring stayed jade.
    const { container } = renderBuilder({ accent: '#7c3aed' });
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.getPropertyValue('--kw-accent')).toBe('#7c3aed');
    expect(root.hasAttribute('data-kw-accent')).toBe(true);
    const css = readFileSync(resolve(import.meta.dirname, '../styles/tokens.css'), 'utf8');
    expect(css).toMatch(/\.kw-root\[data-kw-accent\][^}]*--kw-accent-soft/);
    expect(css).toMatch(/--kw-focus:[^;]*var\(--kw-accent\)/);
  });

  it('gives every step but the trigger an error output, and connects it from Connect to… (RUN-30)', async () => {
    const { container, ref } = renderBuilder();
    expect(container.querySelector('.react-flow__node[data-id="email"] .kwwb-port-err')).not.toBeNull();
    expect(container.querySelector('.react-flow__node[data-id="form"] .kwwb-port-err')).toBeNull();
    act(() => ref.current!.select('email'));
    fireEvent.click(container.querySelector('.react-flow__node[data-id="email"] [data-act="connect"]')!);
    const dialog = await screen.findByRole('dialog', { name: /Connect/ });
    fireEvent.click(within(dialog).getByRole('radio', { name: 'On error' }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Mark as personal/ }));
    const def = ref.current!.getDefinition();
    expect(def.edges.find((e) => e.from === 'email' && e.port === 'error')?.to).toBe('tag');
    expect(def.requires).toEqual(['errorOutputs']);
    expect(container.querySelector('.react-flow__node[data-id="email"] .kwwb-port-err.is-used')).not.toBeNull();
  });

  it('adds, edits, recolours and deletes a sticky note, kept in the definition’s layout (CNV-19)', () => {
    const { ref } = renderBuilder({ chrome: 'full' });
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add a note' }));
    const text = screen.getByRole('textbox', { name: 'Note text' });
    fireEvent.change(text, { target: { value: 'Ask sales before changing this' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pink' }));
    const notes = ref.current!.getDefinition().layout!.notes!;
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ text: 'Ask sales before changing this', color: 'pink' });
    // Notes need no feature: the runtime ignores them.
    expect(ref.current!.getDefinition().requires).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(ref.current!.getDefinition().layout).toBeUndefined();
    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition().layout?.notes).toHaveLength(1);
  });

  it('groups selected steps in a frame to rename and ungroup, and drops deleted steps from it (CNV-19)', () => {
    const { ref, container } = renderBuilder({ chrome: 'full' });
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Select all steps/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Group' }));
    const name = screen.getByRole('textbox', { name: 'Group name' });
    fireEvent.change(name, { target: { value: 'Follow-up' } });
    expect(ref.current!.getDefinition().layout?.groups).toEqual([expect.objectContaining({ label: 'Follow-up', nodes: ['form', 'check', 'email', 'tag'] })]);
    act(() => ref.current!.select('tag'));
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
    expect(ref.current!.getDefinition().layout?.groups?.[0].nodes).toEqual(['form', 'check', 'email']);
    fireEvent.click(screen.getByRole('button', { name: 'Ungroup Follow-up' }));
    expect(ref.current!.getDefinition().layout).toBeUndefined();
  });

  it('connects a used output to another step as a parallel branch from Connect to… (FLW-14)', async () => {
    const { container, ref } = renderBuilder();
    act(() => ref.current!.select('form'));
    fireEvent.click(container.querySelector('.react-flow__node[data-id="form"] [data-act="connect"]')!);
    const dialog = await screen.findByRole('dialog', { name: /Connect/ });
    expect(within(dialog).getByText(/already leads to “Is it a company\?”.*parallel branch/)).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Is it a company/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: /Mark as personal/ }));
    const def = ref.current!.getDefinition();
    expect(def.edges.filter((e) => e.from === 'form').map((e) => e.to)).toEqual(['check', 'tag']);
    expect(def.requires).toEqual(['parallelBranches']);
  });
});

