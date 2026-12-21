import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef, useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkflowBuilder } from '../builder/WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../builder/types';
import { leadRouting } from '../test/fixtures';
import { loaded } from '../test/lazy';
import { createMemoryCollab } from './memory';

afterEach(cleanup);

/** Two editors in one room, as Ada and Bo. */
async function two() {
  const hub = createMemoryCollab();
  const a = createRef<WorkflowBuilderHandle>();
  const b = createRef<WorkflowBuilderHandle>();
  const ada = { id: 'u_ada', name: 'Ada Lovelace' };
  const bo = { id: 'u_bo', name: 'Bo Diddley' };
  const ra = render(<WorkflowBuilder ref={a} definition={leadRouting()} collab={{ adapter: hub, me: ada }} />);
  const rb = render(<WorkflowBuilder ref={b} definition={leadRouting()} collab={{ adapter: hub, me: bo }} />);
  await waitFor(() => expect(hub.sent.filter((m) => m.type === 'hello')).toHaveLength(2));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return { hub, a, b, ra, rb };
}
const setSetting = (ref: React.RefObject<WorkflowBuilderHandle | null>, id: string, key: string, value: unknown) =>
  act(() => {
    const d = ref.current!.getDefinition();
    ref.current!.setDefinition({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, settings: { ...n.settings, [key]: value } } : n)) }, { silent: true });
  });

describe('co-editing, presence and comments (CNV-20)', () => {
  it('merges two people’s edits live, without losing either', async () => {
    const { a, b } = await two();
    await setSetting(a, 'email', 'subject', 'From Ada');
    await setSetting(b, 'email', 'body', 'From Bo');
    await waitFor(() => {
      expect(a.current!.getDefinition().nodes.find((n) => n.id === 'email')!.settings).toMatchObject({ subject: 'From Ada', body: 'From Bo' });
      expect(b.current!.getDefinition()).toEqual(a.current!.getDefinition());
    });
  });

  it('stays in the room when the host re-renders with inline messages (G-21)', async () => {
    const hub = createMemoryCollab();
    let joins = 0;
    const adapter: typeof hub = { ...hub, join: (room, on) => (joins++, hub.join(room, on)) };
    const me = { id: 'u_ada', name: 'Ada Lovelace' };
    let rerender!: (n: number) => void;
    function Host() {
      const [n, setN] = useState(0);
      rerender = setN;
      // A new `messages` object every render, as an inline literal is.
      return <WorkflowBuilder definition={leadRouting()} collab={{ adapter, me }} messages={{ 'term.workflow': `automation${n < 0 ? '!' : ''}` }} />;
    }
    render(<Host />);
    await waitFor(() => expect(joins).toBe(1));
    for (let i = 1; i <= 3; i++) {
      await act(async () => {
        rerender(i);
        await new Promise((r) => setTimeout(r, 10));
      });
    }
    expect(joins).toBe(1);
  });

  it('shows who else is here and what they have selected', async () => {
    const { a, ra, rb } = await two();
    expect(within(ra.container).getByRole('group', { name: '1 other person editing' })).toBeTruthy();
    act(() => a.current!.select('email'));
    await waitFor(() => expect(rb.container.querySelector('.react-flow__node[data-id="email"] .kwwb-peer')?.textContent).toBe('Ada Lovelace'));
  });

  it('posts comments on a step that everyone sees, with replies and resolving', async () => {
    const { a, ra, rb } = await two();
    act(() => a.current!.select('email'));
    fireEvent.click(within(ra.container).getByRole('tab', { name: 'Comments' }));
    await loaded();
    const panel = ra.container.querySelector('[data-role="comments"]') as HTMLElement;
    fireEvent.change(within(panel).getByLabelText('Add a comment'), { target: { value: 'Should this go to sales too?' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Comment' }));
    await waitFor(() => expect(within(rb.container).getByRole('button', { name: '1 comment on “Welcome email”' })).toBeTruthy());
    fireEvent.click(within(panel).getByRole('button', { name: 'Reply' }));
    fireEvent.change(within(panel).getByLabelText('Reply to Ada Lovelace'), { target: { value: 'Yes' } });
    fireEvent.click(within(panel).getAllByRole('button', { name: 'Comment' }).at(-1)!);
    fireEvent.click(within(panel).getByRole('button', { name: 'Resolve' }));
    await waitFor(() => expect(within(rb.container).queryByRole('button', { name: /comment on “Welcome email”/ })).toBeNull());
    expect(screen.getAllByText('Yes').length).toBeGreaterThan(0);
  });
});
