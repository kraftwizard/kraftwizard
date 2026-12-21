/**
 * Saved snippets (G-38): a selection saved through the host's
 * `onSaveSnippet`, and the host's `snippets` inserted again with new IDs, as
 * a paste is. The editor stores none itself.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle, WorkflowBuilderProps, WorkflowSnippet } from './types';
import { leadRouting } from '../test/fixtures';

afterEach(cleanup);

/** A lazily loaded dialog's first load, given time on a busy machine. */
const LOAD = { timeout: 5000 };

/** Two steps and the connection between them, saved from another workflow, with a reference from one to the other. */
const followUp = (): WorkflowSnippet => ({
  id: 'snip_1',
  name: 'Follow up',
  schemaVersion: 1,
  nodes: [
    { id: 'wait', type: 'util.set', name: 'Remember the lead', settings: { name: 'lead', value: '{{form.email}}' }, x: 500, y: 900 },
    { id: 'ping', type: 'slack.message', name: 'Tell sales', settings: { channel: '#sales', message: 'Lead {{wait.value}}' }, x: 500, y: 1030 },
  ],
  edges: [{ id: 'x1', from: 'wait', to: 'ping' }],
});

function setup(props: Partial<WorkflowBuilderProps> = {}) {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} {...props} />);
  const canvas = () => utils.container.querySelector<HTMLElement>('.kwwb-canvas')!;
  const palette = async () => {
    act(() => canvas().focus());
    fireEvent.keyDown(canvas(), { key: 'k', ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Search and commands' }, LOAD);
    const input = within(dialog).getByRole('combobox') as HTMLInputElement;
    return { dialog, input, type: (q: string) => fireEvent.change(input, { target: { value: q } }) };
  };
  return { ref, palette, ...utils };
}

describe('snippets (G-38)', () => {
  it('saves the selected steps and the connections between them through onSaveSnippet', async () => {
    const onSaveSnippet = vi.fn<NonNullable<WorkflowBuilderProps['onSaveSnippet']>>(async () => undefined);
    const { ref } = setup({ onSaveSnippet });
    // Several steps selected: the inspector offers Save as snippet.
    fireEvent.keyDown(document.querySelector('.kwwb-canvas')!, { key: 'a', ctrlKey: true });
    const insp = within(screen.getByRole('complementary', { name: 'Step settings' }));
    fireEvent.click(insp.getByRole('button', { name: 'Save as snippet' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as snippet' }, LOAD);
    const name = within(dialog).getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    // Named after the first step to start with.
    expect(name.value).toBe('Contact form submitted');
    fireEvent.change(name, { target: { value: 'Lead routing' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save snippet' }));
    });
    expect(onSaveSnippet).toHaveBeenCalledTimes(1);
    const saved = onSaveSnippet.mock.calls[0][0];
    expect(saved).toMatchObject({ name: 'Lead routing', schemaVersion: 1 });
    expect(saved.id).toMatch(/^snip_/);
    expect(saved.nodes.map((n) => n.id)).toEqual(['form', 'check', 'email', 'tag']);
    expect(saved.edges.map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(Date.parse(saved.createdAt!)).not.toBeNaN();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Save as snippet' })).toBeNull());
    expect(screen.getAllByText('Saved the snippet “Lead routing”').length).toBeGreaterThan(0);
    // The editor keeps nothing: the workflow is as it was, and there's no snippet to insert until the host passes one.
    expect(ref.current!.getDefinition()).toEqual(leadRouting());
    expect(ref.current!.isDirty()).toBe(false);
  });

  it('saves only the connections inside the selection, from the palette too', async () => {
    const onSaveSnippet = vi.fn(async () => undefined);
    const { ref, palette } = setup({ onSaveSnippet });
    act(() => ref.current!.select('email'));
    const p = await palette();
    p.type('snippet');
    fireEvent.keyDown(p.input, { key: 'Enter' });
    const dialog = await screen.findByRole('dialog', { name: 'Save as snippet' }, LOAD);
    expect(within(dialog).getByText(/Saves “Welcome email”, with their settings/)).toBeTruthy();
    await act(async () => {
      fireEvent.submit(within(dialog).getByRole('textbox', { name: 'Name' }).closest('form')!);
    });
    const saved = (onSaveSnippet.mock.calls[0] as unknown as [WorkflowSnippet])[0];
    expect(saved.name).toBe('Welcome email');
    expect(saved.nodes.map((n) => n.id)).toEqual(['email']);
    // The connection into it, from a step left out, isn't part of it.
    expect(saved.edges).toEqual([]);
  });

  it('keeps the dialog open and says so when the host fails to save', async () => {
    const onError = vi.fn();
    const onSaveSnippet = vi.fn(async () => Promise.reject(new Error('quota')));
    const { ref, palette } = setup({ onSaveSnippet, onError });
    act(() => ref.current!.select('email'));
    const p = await palette();
    p.type('save the selection');
    fireEvent.keyDown(p.input, { key: 'Enter' });
    const dialog = await screen.findByRole('dialog', { name: 'Save as snippet' }, LOAD);
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save snippet' }));
    });
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'onSaveSnippet' }));
    expect(screen.getAllByText('Couldn’t save the snippet. Try again.').length).toBeGreaterThan(0);
    expect(screen.getByRole('dialog', { name: 'Save as snippet' })).toBeTruthy();
  });

  it('offers no saving without onSaveSnippet, in a read-only editor, or without copy and paste', async () => {
    for (const props of [{}, { onSaveSnippet: vi.fn(), readOnly: true }, { onSaveSnippet: vi.fn(), features: { copyPaste: false } }] as Array<Partial<WorkflowBuilderProps>>) {
      const { ref, palette, unmount } = setup(props);
      act(() => ref.current!.select('email'));
      fireEvent.keyDown(document.querySelector('.kwwb-canvas')!, { key: 'a', ctrlKey: true });
      expect(screen.queryByRole('button', { name: 'Save as snippet' })).toBeNull();
      const p = await palette();
      p.type('snippet');
      expect(within(p.dialog).queryByRole('option', { name: /snippet/ })).toBeNull();
      unmount();
    }
  });

  it('inserts a snippet with new IDs, its connection and references rewritten, as one undo step', async () => {
    const { ref, palette } = setup({ snippets: [followUp()] });
    const p = await palette();
    // Listed with the palette's other groups, before any search.
    expect(within(p.dialog).getByText('Snippets')).toBeTruthy();
    p.type('follow');
    const option = within(p.dialog).getByRole('option', { name: /Insert “Follow up”/ });
    expect(option.textContent).toContain('Remember the lead, Tell sales');
    fireEvent.click(option);
    const def = ref.current!.getDefinition();
    expect(def.nodes).toHaveLength(6);
    const [a, b] = def.nodes.slice(4);
    expect([a.type, b.type]).toEqual(['util.set', 'slack.message']);
    // Fresh IDs, never the snippet's, and the reference follows the new ID.
    expect(['wait', 'ping']).not.toContain(a.id);
    expect(b.settings.message).toBe(`Lead {{${a.id}.value}}`);
    expect(def.edges.filter((e) => e.from === a.id && e.to === b.id)).toHaveLength(1);
    // Their shape kept: one under the other.
    expect(b.y! - a.y!).toBe(130);
    expect(screen.getAllByText('Inserted “Follow up”').length).toBeGreaterThan(0);
    // The new steps are selected, and one undo takes them away.
    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
  });

  it('inserts the same snippet twice without clashing IDs', async () => {
    const { ref, palette } = setup({ snippets: [followUp()] });
    for (let i = 0; i < 2; i++) {
      const p = await palette();
      p.type('follow');
      fireEvent.keyDown(p.input, { key: 'Enter' });
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search and commands' })).toBeNull());
    }
    const ids = ref.current!.getDefinition().nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(8);
  });

  it('leaves out steps this account may not use, as a paste does, and says so', async () => {
    const { ref, palette } = setup({ snippets: [followUp()], allowedSteps: ['Triggers', 'logic.if', 'email.send', 'util.set'] });
    const p = await palette();
    p.type('follow');
    fireEvent.keyDown(p.input, { key: 'Enter' });
    const def = ref.current!.getDefinition();
    expect(def.nodes.map((n) => n.type).filter((t) => t === 'slack.message')).toHaveLength(0);
    expect(def.nodes).toHaveLength(5);
    expect(screen.getAllByText(/so not pasted: Slack message/).length).toBeGreaterThan(0);
  });

  it('offers no snippets to insert in a read-only editor', async () => {
    const { palette } = setup({ snippets: [followUp()], readOnly: true });
    const p = await palette();
    expect(within(p.dialog).queryByText('Snippets')).toBeNull();
  });
});
