/**
 * The editor inside someone else's page: test runs and saves that end when
 * they should (G-22), keys and styles that don't fight the host's (G-23), and
 * copy and paste through the system clipboard (G-24).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { RunRecord } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';
import { leadRouting } from '../test/fixtures';
import { loaded } from '../test/lazy';

afterEach(() => {
  cleanup();
  document.body.style.backgroundColor = '';
  getSelection()?.removeAllRanges();
});

const renderBuilder = (props: Partial<React.ComponentProps<typeof WorkflowBuilder>> = {}) => {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} {...props} />);
  const region = () => utils.container.querySelector<HTMLElement>('.kwwb')!;
  const node = (id: string) => utils.container.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`)!;
  return { ref, region, node, ...utils };
};
const sleep = (ms: number) => act(async () => new Promise<void>((r) => setTimeout(r, ms)));

describe('test runs and saves that end (G-22)', () => {
  it('aborts a live test run when setDefinition loads another workflow, and when the editor unmounts', async () => {
    const signals: AbortSignal[] = [];
    const onTestRun = vi.fn((_req: unknown, ctx: { signal: AbortSignal }) => {
      signals.push(ctx.signal);
      return new Promise<RunRecord>(() => undefined);
    });
    const { ref, unmount } = renderBuilder({ onTestRun });
    act(() => void ref.current!.testRun('live'));
    const ok = await screen.findByRole('button', { name: 'Run it live' });
    await act(async () => {
      fireEvent.click(ok);
    });
    expect(signals).toHaveLength(1);
    act(() => ref.current!.setDefinition({ ...leadRouting(), id: 'wf_other' }));
    expect(signals[0].aborted).toBe(true);
    // Asked once already: the next live run starts straight away.
    await act(async () => void ref.current!.testRun('live'));
    expect(signals).toHaveLength(2);
    unmount();
    expect(signals[1].aborted).toBe(true);
  });

  it('gives up on a save after saveTimeout, and shows a lasting error and onSaveError until a save goes through', async () => {
    const onSaveError = vi.fn();
    const onSave = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network down'))
      .mockImplementationOnce(() => new Promise(() => undefined))
      .mockResolvedValueOnce({ revision: 2 });
    const { ref, region } = renderBuilder({ chrome: 'full', onSave, onSaveError, saveTimeout: 50 });
    act(() => ref.current!.select('tag'));
    fireEvent.keyDown(region(), { key: 'Delete' });

    await act(async () => {
      expect(await ref.current!.save()).toBe(false);
    });
    expect(onSaveError).toHaveBeenLastCalledWith(expect.objectContaining({ message: 'Network down' }), expect.objectContaining({ timedOut: false }));
    await loaded();
    expect(screen.getByRole('alert').textContent).toMatch(/aren’t saved/);

    // A save that never answers: given up on after 50 ms, and Save works again.
    let second!: Promise<boolean | 'hung'>;
    act(() => {
      second = Promise.race([ref.current!.save(), new Promise<'hung'>((r) => setTimeout(() => r('hung'), 1000))]);
    });
    await act(async () => {
      expect(await second).toBe(false);
    });
    expect(onSaveError).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'SaveTimeoutError' }), expect.objectContaining({ timedOut: true }));
    expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('alert').textContent).toMatch(/too long/);
    expect(ref.current!.isDirty()).toBe(true);

    // Still there after the toast has gone; Retry saves, and a save that goes through clears it.
    await act(async () => {
      fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Retry' }));
    });
    await waitFor(() => expect(ref.current!.isDirty()).toBe(false));
    expect(onSave).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('keys and styles that leave the host alone (G-23)', () => {
  it('keeps an Escape the editor used from reaching the host, and passes on one it didn’t', () => {
    const host = vi.fn();
    const ref = createRef<WorkflowBuilderHandle>();
    const { container } = render(
      // A host dialog that closes on Escape.
      <div onKeyDown={(e) => host(e.key)}>
        <WorkflowBuilder ref={ref} definition={leadRouting()} />
      </div>
    );
    act(() => ref.current!.select('email'));
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Escape' });
    expect(container.querySelector('.kwwb-node.is-sel')).toBeNull();
    expect(host).not.toHaveBeenCalled();
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Escape' });
    expect(host).toHaveBeenCalledWith('Escape');
  });

  it('leaves Ctrl+C and Ctrl+A to the browser while text is selected', async () => {
    const { ref, region, container } = renderBuilder();
    act(() => ref.current!.select('email'));
    const range = document.createRange();
    range.selectNodeContents(container.querySelector('.kwwb-node[data-id="email"] b')!);
    getSelection()!.addRange(range);
    fireEvent.keyDown(region(), { key: 'c', ctrlKey: true });
    expect(fireEvent.keyDown(region(), { key: 'a', ctrlKey: true })).toBe(true);
    await sleep(10);
    expect(screen.queryByText(/Copied/)).toBeNull();
    expect(container.querySelectorAll('.kwwb-node.is-sel')).toHaveLength(1);
  });

  it('checks features and allowed steps on every shortcut: Ctrl+D, Ctrl+X', () => {
    for (const props of [{ features: { duplicate: false } }, { allowedSteps: ['Triggers', 'Logic', 'Utilities'] }]) {
      const { ref, region, unmount } = renderBuilder(props);
      act(() => ref.current!.select('email'));
      fireEvent.keyDown(region(), { key: 'd', ctrlKey: true });
      expect(ref.current!.getDefinition().nodes).toHaveLength(4);
      unmount();
    }
    // Cut without copy and paste would only delete.
    const { ref, region } = renderBuilder({ features: { copyPaste: false } });
    act(() => ref.current!.select('email'));
    fireEvent.keyDown(region(), { key: 'x', ctrlKey: true });
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
  });

  it('follows the host page’s colours with theme="inherit", not the system’s', () => {
    const media = vi.mocked(window.matchMedia);
    const system = media.getMockImplementation();
    try {
      // A dark page on a light system.
      document.body.style.backgroundColor = 'rgb(17, 17, 17)';
      const a = renderBuilder({ theme: 'inherit' });
      expect(a.container.firstElementChild!.getAttribute('data-kw-theme')).toBe('dark');
      a.unmount();
      // A light page on a dark system.
      media.mockImplementation((query: string) => ({ ...system!(query), matches: query.includes('dark') }));
      document.body.style.backgroundColor = 'rgb(250, 250, 250)';
      const b = renderBuilder();
      expect(b.container.firstElementChild!.getAttribute('data-kw-theme')).toBe('light');
      // `light` and `dark` still win.
      b.rerender(<WorkflowBuilder definition={leadRouting()} theme="dark" />);
      expect(b.container.firstElementChild!.getAttribute('data-kw-theme')).toBe('dark');
    } finally {
      media.mockImplementation(system!);
    }
  });
});

const MIME = 'application/x-kraftwizard-steps+json';

/** A copy, cut or paste event with its own clipboard, as a browser sends one. */
function clipboardEvent(type: 'copy' | 'cut' | 'paste', data: Map<string, string>) {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'clipboardData', {
    value: {
      setData: (k: string, v: string) => void data.set(k, v),
      getData: (k: string) => data.get(k) ?? '',
      get types() {
        return [...data.keys()];
      },
    },
  });
  return e;
}

describe('copy and paste through the system clipboard (G-24)', () => {
  it('copies the selected steps to the system clipboard as a typed payload', () => {
    const { ref, node } = renderBuilder();
    act(() => ref.current!.select('email'));
    act(() => node('email').focus());
    const data = new Map<string, string>();
    const e = clipboardEvent('copy', data);
    act(() => void document.activeElement!.dispatchEvent(e));
    expect(e.defaultPrevented).toBe(true);
    expect(JSON.parse(data.get(MIME)!)).toMatchObject({ kraftwizard: 'steps/1', schemaVersion: 1, nodes: [expect.objectContaining({ id: 'email', type: 'email.send' })], edges: [] });
    expect(data.get('text/plain')).toBe(data.get(MIME));
  });

  it('pastes steps copied in another tab, through the same checks as an imported workflow', async () => {
    const { ref, node } = renderBuilder({ allowedSteps: ['Triggers', 'Logic', 'Utilities'] });
    act(() => node('check').focus());
    const payload = {
      kraftwizard: 'steps/1',
      schemaVersion: 1,
      nodes: [
        { id: 'x1', type: 'util.set', name: 'From the other tab', settings: { name: 'a', value: '{{x2.value}}' }, x: 0, y: 400 },
        { id: 'x2', type: 'email.send', name: 'Not allowed here', settings: {}, x: 0, y: 530 },
      ],
      edges: [{ id: 'ex', from: 'x1', to: 'x2' }],
    };
    // Some apps keep only the text; the payload says what it is.
    const paste = clipboardEvent('paste', new Map([['text/plain', JSON.stringify(payload)]]));
    act(() => void document.activeElement!.dispatchEvent(paste));
    expect(paste.defaultPrevented).toBe(true);
    await waitFor(() => expect(ref.current!.getDefinition().nodes.map((n) => n.name)).toContain('From the other tab'));
    expect(ref.current!.getDefinition().nodes.map((n) => n.name)).not.toContain('Not allowed here');
    expect(ref.current!.getDefinition().nodes).toHaveLength(5);
    expect(await screen.findByText(/Not available in this workspace/)).toBeTruthy();

    // A payload that fails the checks changes nothing, and says why.
    const bad = clipboardEvent('paste', new Map([[MIME, JSON.stringify({ kraftwizard: 'steps/1', nodes: 'not a list', edges: [] })]]));
    act(() => void document.activeElement!.dispatchEvent(bad));
    expect(await screen.findByText(/That isn’t valid JSON/)).toBeTruthy();
    expect(ref.current!.getDefinition().nodes).toHaveLength(5);
  });

  it('falls back to the in-page copy when the browser sends no clipboard event', async () => {
    const { ref, region } = renderBuilder();
    act(() => ref.current!.select('tag'));
    fireEvent.keyDown(region(), { key: 'c', ctrlKey: true });
    await sleep(10);
    fireEvent.keyDown(region(), { key: 'v', ctrlKey: true });
    await sleep(10);
    expect(ref.current!.getDefinition().nodes.filter((n) => n.type === 'util.set')).toHaveLength(2);
  });
});
