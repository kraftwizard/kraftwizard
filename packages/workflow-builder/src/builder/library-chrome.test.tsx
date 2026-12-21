/**
 * Acceptance criteria built without a test of their own (G-39): a newly
 * registered step appears in the library (LIB-01), library search (LIB-02),
 * and the embedded chrome (EMB-05).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createRef } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createStepRegistry, type StepManifest } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';
import { leadRouting } from '../test/fixtures';

const ticket: StepManifest = {
  type: 'orbit.createTicket',
  version: 1,
  label: 'Create ticket',
  group: 'Actions',
  icon: 'box',
  description: 'Opens a support ticket in Orbit.',
  ports: [{ id: 'out', label: '' }],
  settings: [{ id: 'wf-title', name: 'title', type: 'text', props: { label: 'Title' } }],
  output: { type: 'object', properties: { id: { type: 'string' } } },
};

const renderBuilder = (props: Partial<React.ComponentProps<typeof WorkflowBuilder>> = {}) => {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} {...props} />);
  return { ref, ...utils };
};
const library = () => {
  fireEvent.click(screen.getByRole('tab', { name: 'Steps' }));
  return document.querySelector<HTMLInputElement>('[data-role="lib-search"]')!;
};

afterEach(cleanup);

describe('the step library (LIB-01, LIB-02)', () => {
  it('lists a newly registered step under its own group, with its description, and adds it', () => {
    const { ref } = renderBuilder({ registry: createStepRegistry([ticket]) });
    library();
    const group = screen.getByRole('group', { name: 'Actions' });
    const button = within(group).getByRole('button', { name: /Create ticket/ });
    expect(group.textContent).toContain('Opens a support ticket in Orbit.');
    fireEvent.click(button);
    expect(ref.current!.getDefinition().nodes.some((n) => n.type === 'orbit.createTicket')).toBe(true);
  });

  it('finds steps by name, group, description or type', () => {
    renderBuilder({ registry: createStepRegistry([ticket]) });
    const search = library();
    for (const q of ['create tick', 'support ticket', 'orbit.create']) {
      fireEvent.change(search, { target: { value: q } });
      expect(screen.getByRole('button', { name: /Create ticket/ }), q).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Slack message/ }), q).toBeNull();
    }
    fireEvent.change(search, { target: { value: 'utilities' } });
    expect(screen.getByRole('button', { name: /Set variable/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Create ticket/ })).toBeNull();
    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getByRole('button', { name: /Slack message/ })).toBeTruthy();
  });

  it('picks from the keyboard: the arrows move through the matches, Enter adds one, Escape clears', () => {
    const { ref } = renderBuilder({ registry: createStepRegistry([ticket]) });
    const search = library();
    search.focus();
    fireEvent.change(search, { target: { value: 'ticket' } });
    // Enter in the search adds the first match.
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(ref.current!.getDefinition().nodes.filter((n) => n.type === 'orbit.createTicket')).toHaveLength(1);
    // The arrows go into the list and back; Enter on a match adds it.
    fireEvent.change(search, { target: { value: 'slack' } });
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    const first = document.activeElement as HTMLElement;
    expect(first.textContent).toMatch(/Slack message/);
    fireEvent.keyDown(first, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(search);
    // Escape clears the search, and the editor keeps the selection for its own Escape.
    const selected = ref.current!.getSelection();
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(search.value).toBe('');
    expect(ref.current!.getSelection()).toEqual(selected);
    expect(document.querySelector('.kwwb-lib-item[data-type="orbit.createTicket"]')).toBeTruthy();
  });
});

describe('embedded chrome (EMB-05)', () => {
  const onPublish = async () => undefined;

  it('drops Save and Publish so the host’s buttons drive them, and keeps Test run', () => {
    renderBuilder({ chrome: 'embedded', onPublish });
    expect(screen.queryByRole('button', { name: /^(Save|Saved)$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Test run/ }).length).toBeGreaterThan(0);
  });

  it('shows them in full chrome, and lets the host hide them', () => {
    renderBuilder({ chrome: 'full', onPublish });
    expect(screen.getByRole('button', { name: /^(Save|Saved)$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy();
    cleanup();
    renderBuilder({ chrome: 'full', onPublish, toolbar: { hide: ['save', 'publish'] } });
    expect(screen.queryByRole('button', { name: /^(Save|Saved)$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
  });
});
