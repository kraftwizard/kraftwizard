/**
 * Error boundaries (G-07): a step, the inspector, a panel or a dialog that
 * throws — or a lazy chunk that won't load — shows a small fallback with
 * Retry and is reported to `onError`; the rest of the editor keeps working.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createStepRegistry, type StepManifest, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';
import { leadRouting } from '../test/fixtures';
import { loaded } from '../test/lazy';

// The Templates panel's chunk: fails to load while `fails` is above zero.
const chunk = vi.hoisted(() => ({ fails: 0, loads: 0 }));
vi.mock('./panels/Templates', async (importOriginal) => {
  chunk.loads++;
  if (chunk.fails > 0) {
    chunk.fails--;
    throw new TypeError('Failed to fetch dynamically imported module');
  }
  return importOriginal();
});

const custom = (patch: Partial<StepManifest>): StepManifest =>
  ({ type: 'acme.ping', version: 1, label: 'Ping', group: 'Actions', icon: 'zap', description: 'Pings', ports: [{ id: 'out', label: '' }], settings: [], output: {}, ...patch }) as StepManifest;

const renderBuilder = (props: Partial<React.ComponentProps<typeof WorkflowBuilder>> = {}) => {
  const ref = createRef<WorkflowBuilderHandle>();
  const onError = vi.fn();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} onError={onError} {...props} />);
  return { ref, onError, ...utils };
};

let quiet: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  // React logs every error a boundary catches.
  quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  quiet.mockRestore();
  chunk.fails = 0;
  chunk.loads = 0;
});

describe('error boundaries (G-07)', () => {
  it('shows a step that fails to render as a fallback in its place, and the rest of the canvas keeps working', () => {
    const def: WorkflowDefinition = leadRouting();
    // A stored definition the host didn't check: a name that isn't text.
    (def.nodes[2] as { name: unknown }).name = { en: 'Welcome email' };
    const { onError, container } = renderBuilder({ definition: def });
    const node = container.querySelector('.react-flow__node[data-id="email"]')!;
    expect(within(node as HTMLElement).getByRole('alert').textContent).toContain('This part of the editor hit an error');
    expect(within(node as HTMLElement).getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(screen.getByText('Mark as personal')).toBeTruthy();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'node', id: 'email', error: expect.any(Error) }));
  });

  it('shows a fallback in the inspector when a step’s settings form throws, and recovers on another step', () => {
    // A host field whose options aren't a list.
    const bad = custom({ settings: [{ id: 'mode', name: 'mode', type: 'select', props: { label: 'Mode', options: 'fast,slow' as unknown as string[] } }] });
    const def = leadRouting();
    def.nodes.push({ id: 'ping', type: 'acme.ping', name: 'Ping the team', settings: {}, x: 150, y: 390 });
    def.edges.push({ id: 'e4', from: 'tag', to: 'ping' });
    const { ref, onError, container } = renderBuilder({ definition: def, registry: createStepRegistry([bad]) });
    act(() => ref.current!.select('ping'));
    const insp = container.querySelector('.kwwb-insp') as HTMLElement;
    expect(within(insp).getByRole('alert').textContent).toContain('This part of the editor hit an error');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'inspector', id: 'ping' }));
    expect(screen.getByText('Welcome email')).toBeTruthy();
    act(() => ref.current!.select('email'));
    expect(within(insp).queryByRole('alert')).toBeNull();
    expect(within(insp).getByDisplayValue('Welcome email')).toBeTruthy();
  });

  it('shows a fallback for a side panel that throws, and the other panels still open', () => {
    // A host manifest whose description isn't text: the step library can't draw it.
    const bad = custom({ description: { en: 'Pings' } as unknown as string });
    const { onError, container } = renderBuilder({ registry: createStepRegistry([bad]) });
    fireEvent.click(screen.getByRole('tab', { name: 'Steps' }));
    const panel = container.querySelector('[data-role="panel"]') as HTMLElement;
    expect(within(panel).getByRole('alert').textContent).toContain('This part of the editor hit an error');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'panel', id: 'add' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Outline' }));
    expect(within(panel).queryByRole('alert')).toBeNull();
  });

  it('loads a panel’s chunk again once when it fails, then shows Retry, which imports it again', async () => {
    chunk.fails = 2;
    const { onError, container } = renderBuilder();
    fireEvent.click(screen.getByRole('tab', { name: 'Templates' }));
    await loaded();
    const panel = container.querySelector('[data-role="panel"]') as HTMLElement;
    // Tried twice before giving up.
    expect(chunk.loads).toBe(2);
    expect(within(panel).getByRole('alert').textContent).toContain('This part of the editor hit an error');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'chunk', id: 'templates', error: expect.any(Error) }));
    expect(screen.getByText('Welcome email')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Retry' }));
    await loaded();
    expect(chunk.loads).toBe(3);
    expect(within(panel).queryByRole('alert')).toBeNull();
    expect(within(panel).getByRole('heading', { name: 'Templates' })).toBeTruthy();
  });

  it('translates the fallback, and a host can reword it with `messages`', () => {
    const def = leadRouting();
    (def.nodes[2] as { name: unknown }).name = { es: 'Correo' };
    renderBuilder({ definition: def, locale: 'es', messages: { 'err.retry': 'Volver a cargar' } });
    expect(screen.getByRole('alert').textContent).toContain('Esta parte del editor ha tenido un error');
    expect(screen.getByRole('button', { name: 'Volver a cargar' })).toBeTruthy();
  });
});
