// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore from '../store';
import { FormBuilder } from '../FormBuilder';
import { TreeView } from './TreeView';
import { positionFromRects } from './dropIndicator';

/**
 * The designer by keyboard and screen reader (BLD-15).
 *
 * Selecting a field was click-only: the whole card was dnd-kit's drag
 * activator, so Enter on it started a drag and never selected. The rendered
 * field's real inputs sat in the tab order — the stylesheet claimed the canvas
 * made them `inert`, but nothing did. The tree had no tab stop until something
 * was selected and no arrow keys; reordering was drag-only (WCAG 2.5.7);
 * drag announcements read raw ids; and deleting a field dropped focus on the
 * page.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const schema: FormSchema = {
  id: 'keyboard',
  version: '1',
  settings: {},
  fields: [
    { id: 'f-name', name: 'name', type: 'text', props: { label: 'Name' } },
    { id: 'f-email', name: 'email', type: 'email', props: { label: 'Contact email' } },
    {
      id: 'f-details',
      name: 'details',
      type: 'panel',
      props: { label: 'Details', collapsible: true, defaultOpen: false },
      children: [{ id: 'f-notes', name: 'notes', type: 'textarea', props: { label: 'Notes' } }],
    },
  ],
};

beforeEach(() => useBuilderStore.getState().loadSchema(schema));

const card = (name: string) => screen.getByRole('group', { name });
const ids = (fields: FieldDefinition[] = useBuilderStore.getState().schema.fields) => fields.map((f) => f.id);

/** Every element Tab can reach inside `root`, as a browser honouring `inert` would see it. */
function tabbable(root: HTMLElement): HTMLElement[] {
  const candidates = root.querySelectorAll<HTMLElement>(
    'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]'
  );
  return Array.from(candidates).filter(
    (el) =>
      el.tabIndex >= 0 &&
      !(el as HTMLButtonElement).disabled &&
      !el.closest('[inert]') &&
      (el as HTMLInputElement).type !== 'hidden'
  );
}

describe('the canvas', () => {
  it('lets a field card take focus, and Enter selects it instead of starting a drag', () => {
    render(<FormBuilder store={useBuilderStore} />);
    const name = card('Name, Text');
    name.focus();
    expect(name).toHaveFocus();

    fireEvent.keyDown(name, { key: 'Enter', code: 'Enter' });
    expect(useBuilderStore.getState().selectedFieldId).toBe('f-name');
    expect(screen.getByRole('button', { name: 'Drag Name' })).not.toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('[id^="DndLiveRegion"]')?.textContent ?? '').not.toMatch(/Picked up/);
  });

  it('keeps the rendered fields out of the tab order: one stop per card, plus the selected card’s controls', () => {
    const { container } = render(<FormBuilder store={useBuilderStore} />);
    const canvas = container.querySelector<HTMLElement>('.kwf-canvas-form')!;

    // The real text input renders, but inert.
    const input = card('Name, Text').querySelector('input')!;
    expect(input.closest('[inert]')).not.toBeNull();

    const cards = ['Name, Text', 'Contact email, Email', 'Details, Panel', 'Notes, Text Area'].map(card);
    expect(tabbable(canvas)).toEqual(cards);

    fireEvent.click(card('Contact email, Email'));
    const controls = within(card('Contact email, Email')).getAllByRole('button');
    expect(tabbable(canvas)).toEqual([cards[0], cards[1], ...controls, cards[2], cards[3]]);
  });

  it('shows a collapsed-by-default panel’s fields, with no toggle to tab to', () => {
    render(<FormBuilder store={useBuilderStore} />);
    const notes = card('Notes, Text Area');
    expect(notes.closest('[data-state="closed"], [hidden]')).toBeNull();
    expect(within(card('Details, Panel')).queryByRole('button', { name: 'Details' })).toBeNull();
  });

  it('drags from a handle, announcing fields by name rather than id', async () => {
    render(<FormBuilder store={useBuilderStore} />);
    const handle = screen.getByRole('button', { name: 'Drag Contact email' });
    expect(handle).toHaveAttribute('aria-roledescription', 'sortable');

    handle.focus();
    fireEvent.keyDown(handle, { key: ' ', code: 'Space' });
    const live = () => document.querySelector('[id^="DndLiveRegion"]')?.textContent ?? '';
    await waitFor(() => expect(live()).toBe('Picked up Contact email.'));

    fireEvent.keyDown(handle, { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(live()).toBe('Moving Contact email was cancelled.'));
    expect(ids()).toEqual(['f-name', 'f-email', 'f-details']);
  });

  it('moves a field up and down among its siblings without dragging', () => {
    render(<FormBuilder store={useBuilderStore} />);
    expect(screen.getByRole('button', { name: 'Move Name up' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Move Name down' }));
    expect(ids()).toEqual(['f-email', 'f-name', 'f-details']);

    fireEvent.click(screen.getByRole('button', { name: 'Move Details down' }));
    expect(ids()).toEqual(['f-email', 'f-name', 'f-details']);
    expect(screen.getByRole('button', { name: 'Move Details down' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Move Details up' }));
    expect(ids()).toEqual(['f-email', 'f-details', 'f-name']);
  });

  it('moves the selected field with Alt+Arrow keys, keeping focus on it', () => {
    render(<FormBuilder store={useBuilderStore} />);
    card('Name, Text').focus();
    fireEvent.click(card('Name, Text'));
    fireEvent.keyDown(card('Name, Text'), { key: 'ArrowDown', altKey: true });
    expect(ids()).toEqual(['f-email', 'f-name', 'f-details']);
    expect(card('Name, Text')).toHaveFocus();
    fireEvent.keyDown(card('Name, Text'), { key: 'ArrowUp', altKey: true });
    expect(ids()).toEqual(['f-name', 'f-email', 'f-details']);
  });

  it('keeps focus on a moved field’s control', () => {
    render(<FormBuilder store={useBuilderStore} />);
    fireEvent.click(card('Name, Text'));
    const down = screen.getByRole('button', { name: 'Move Name down' });
    down.focus();
    fireEvent.click(down);
    expect(screen.getByRole('button', { name: 'Move Name down' })).toHaveFocus();
  });

  it('moves focus to the next field when one is deleted, not to the page', () => {
    render(<FormBuilder store={useBuilderStore} />);
    fireEvent.click(card('Name, Text'));
    const remove = screen.getByRole('button', { name: 'Delete Name' });
    remove.focus();
    fireEvent.click(remove);
    expect(ids()).toEqual(['f-email', 'f-details']);
    expect(card('Contact email, Email')).toHaveFocus();
  });

  it('moves focus to the field before when the last one is deleted with the Delete key', () => {
    render(<FormBuilder store={useBuilderStore} />);
    const details = card('Details, Panel');
    details.focus();
    fireEvent.keyDown(details, { key: 'Enter', code: 'Enter' });
    fireEvent.keyDown(details, { key: 'Delete' });
    expect(ids()).toEqual(['f-name', 'f-email']);
    expect(card('Contact email, Email')).toHaveFocus();
  });
});

describe('the structure tree', () => {
  const item = (name: RegExp) => screen.getByRole('treeitem', { name });

  it('has exactly one tab stop, even with nothing selected', () => {
    render(<TreeView />);
    const stops = screen.getAllByRole('treeitem').filter((el) => el.tabIndex === 0);
    expect(stops).toEqual([item(/^Name/)]);
    // The row's buttons are reached by keys, not by tabbing through every row.
    expect(screen.getAllByRole('button').filter((el) => el.tabIndex >= 0)).toEqual([]);
  });

  it('moves focus with the arrow keys, Home and End', () => {
    render(<TreeView />);
    item(/^Name/).focus();
    fireEvent.keyDown(item(/^Name/), { key: 'ArrowDown' });
    expect(item(/^Contact email/)).toHaveFocus();
    fireEvent.keyDown(item(/^Contact email/), { key: 'End' });
    expect(item(/^Notes/)).toHaveFocus();
    fireEvent.keyDown(item(/^Notes/), { key: 'ArrowLeft' });
    expect(item(/^Details/)).toHaveFocus();
    fireEvent.keyDown(item(/^Details/), { key: 'ArrowLeft' });
    expect(item(/^Details/)).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('treeitem', { name: /^Notes/ })).toBeNull();
    fireEvent.keyDown(item(/^Details/), { key: 'ArrowRight' });
    expect(item(/^Details/)).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(item(/^Details/), { key: 'ArrowRight' });
    expect(item(/^Notes/)).toHaveFocus();
    fireEvent.keyDown(item(/^Notes/), { key: 'Home' });
    expect(item(/^Name/)).toHaveFocus();
    // The focused row is the tab stop.
    fireEvent.keyDown(item(/^Name/), { key: 'ArrowDown' });
    expect(screen.getAllByRole('treeitem').filter((el) => el.tabIndex === 0)).toEqual([item(/^Contact email/)]);
  });

  it('selects with Enter, renames with F2 and deletes the focused row with Delete', () => {
    render(<TreeView />);
    const email = item(/^Contact email/);
    email.focus();
    fireEvent.keyDown(email, { key: 'Enter' });
    expect(useBuilderStore.getState().selectedFieldId).toBe('f-email');

    fireEvent.keyDown(email, { key: 'F2' });
    const nameInput = screen.getByRole('textbox', { name: 'Field name' });
    expect(nameInput).toHaveFocus();
    // A name the field cannot take keeps the box open, saying why (BLD-06).
    fireEvent.change(nameInput, { target: { value: 'work email' } });
    fireEvent.keyDown(nameInput, { key: 'Enter' });
    expect(nameInput).toHaveAccessibleDescription(/letters, digits/);
    expect(useBuilderStore.getState().schema.fields[1].name).toBe('email');
    fireEvent.change(nameInput, { target: { value: 'work_email' } });
    fireEvent.keyDown(nameInput, { key: 'Enter' });
    expect(useBuilderStore.getState().schema.fields[1].name).toBe('work_email');
    expect(item(/^Contact email/)).toHaveFocus();

    fireEvent.keyDown(item(/^Name/), { key: 'Delete' });
    expect(ids()).toEqual(['f-email', 'f-details']);
    expect(item(/^Contact email/)).toHaveFocus();
  });
});

describe('a keyboard drop', () => {
  // Keyboard drags have no pointer, and every one landed *before* its
  // target — so moving a field down one place never moved it at all.
  it('goes after a target below where the drag started, before one above', () => {
    const start = { top: 100 };
    expect(positionFromRects(start, { top: 160 })).toBe('after');
    expect(positionFromRects(start, { top: 40 })).toBe('before');
  });
});
