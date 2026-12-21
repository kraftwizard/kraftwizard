// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, fireEvent, cleanup, act, createEvent } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore, forgetPageCopy } from './store';

/**
 * Copy and paste on the canvas (F-W3).
 *
 * Cmd/Ctrl+V did nothing with no field selected: the shortcut handler gave
 * up before paste whenever nothing was selected, so copying a field,
 * clicking the empty canvas and pasting lost the copy. And a copy never left
 * the designer it was made in: nothing reached the system clipboard, so it
 * could not be pasted into another designer, another tab, or after a reload.
 */

/** Let the paste the browser never followed with a paste event go ahead. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)));

/** A clipboard event carrying `text`, as the browser fires it, with what the page wrote back. */
function clipboardEvent(kind: 'copy' | 'paste', el: Element, text = '') {
  const data = new Map<string, string>([['text/plain', text]]);
  const clipboardData = { getData: (type: string) => data.get(type) ?? '', setData: (type: string, value: string) => void data.set(type, value) };
  const event = createEvent[kind](el, { clipboardData });
  Object.defineProperty(event, 'clipboardData', { value: clipboardData });
  fireEvent(el, event);
  return { prevented: event.defaultPrevented, text: data.get('text/plain') ?? '' };
}

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  forgetPageCopy?.();
});

const form: FormSchema = {
  id: 'clip',
  version: '1',
  fields: [{ id: 'a', name: 'email', type: 'email', props: { label: 'Email' } }],
};

const ids = (schema: FormSchema) => schema.fields.map((field) => field.id);

describe('Cmd/Ctrl+V', () => {
  it('pastes with no field selected, at the end of the form', async () => {
    const store = createBuilderStore({ autosave: false });
    const { container } = render(<FormBuilder store={store} initialSchema={form} />);
    act(() => store.getState().selectField('a'));
    const card = container.querySelector<HTMLElement>('[data-field-id="a"]')!;
    fireEvent.keyDown(card, { key: 'c', ctrlKey: true });

    act(() => store.getState().selectField(null));
    fireEvent.keyDown(container.querySelector('.kwf-canvas-form')!, { key: 'v', ctrlKey: true });
    await settle();

    const after = ids(store.getState().schema);
    expect(after).toHaveLength(2);
    expect(after[0]).toBe('a');
    expect(store.getState().schema.fields[1].props?.label).toBe('Email');
  });

  it('leaves the key alone when nothing was copied', async () => {
    const store = createBuilderStore({ autosave: false });
    const { container } = render(<FormBuilder store={store} initialSchema={form} />);
    const event = fireEvent.keyDown(container.querySelector('.kwf-canvas-form')!, { key: 'v', ctrlKey: true });
    expect(event).toBe(true); // not prevented
    await settle();
    expect(ids(store.getState().schema)).toEqual(['a']);
  });
});

describe('copying a field', () => {
  it('puts it on the system clipboard, and pastes it from there into another designer', () => {
    const a = createBuilderStore({ autosave: false });
    const b = createBuilderStore({ autosave: false });
    const { container } = render(
      <>
        <FormBuilder store={a} initialSchema={form} />
        <FormBuilder store={b} initialSchema={{ id: 'other', version: '1', fields: [] }} />
      </>
    );
    act(() => a.getState().selectField('a'));
    const [first, second] = container.querySelectorAll<HTMLElement>('.kwf-builder');
    const card = first.querySelector<HTMLElement>('[data-field-id="a"]')!;
    fireEvent.keyDown(card, { key: 'c', ctrlKey: true });
    const copied = clipboardEvent('copy', card);
    expect(copied.prevented).toBe(true);
    expect(JSON.parse(copied.text).field.props.label).toBe('Email');

    // As after a reload: only the system clipboard has it.
    const pasted = clipboardEvent('paste', second.querySelector('.kwf-canvas-form')!, copied.text);
    expect(pasted.prevented).toBe(true);
    expect(b.getState().schema.fields.map((f) => f.props?.label)).toEqual(['Email']);
  });

  it('pastes the copy made in another designer on the page where the clipboard is not allowed', async () => {
    const a = createBuilderStore({ autosave: false });
    const b = createBuilderStore({ autosave: false });
    const { container } = render(
      <>
        <FormBuilder store={a} initialSchema={form} />
        <FormBuilder store={b} initialSchema={{ id: 'other', version: '1', fields: [] }} />
      </>
    );
    act(() => a.getState().selectField('a'));
    fireEvent.keyDown(container.querySelector('[data-field-id="a"]')!, { key: 'c', ctrlKey: true });
    const second = container.querySelectorAll<HTMLElement>('.kwf-builder')[1];
    fireEvent.keyDown(second.querySelector('.kwf-canvas-form')!, { key: 'v', ctrlKey: true });
    await settle();
    expect(b.getState().schema.fields.map((f) => f.props?.label)).toEqual(['Email']);
  });

  it('pastes nothing once something else is copied over it, nor a broken field', () => {
    const store = createBuilderStore({ autosave: false });
    const { container } = render(<FormBuilder store={store} initialSchema={form} />);
    act(() => store.getState().selectField('a'));
    const card = container.querySelector<HTMLElement>('[data-field-id="a"]')!;
    fireEvent.keyDown(card, { key: 'c', ctrlKey: true });
    clipboardEvent('copy', card);
    const canvas = container.querySelector('.kwf-canvas-form')!;
    clipboardEvent('paste', canvas, 'some words copied from elsewhere');
    clipboardEvent('paste', canvas, '{"kwfField":1,"field":{"id":7}}');
    expect(ids(store.getState().schema)).toEqual(['a']);
  });

  it('leaves text the user selected to the browser', () => {
    const store = createBuilderStore({ autosave: false });
    const { container } = render(<FormBuilder store={store} initialSchema={form} />);
    act(() => store.getState().selectField('a'));
    const card = container.querySelector<HTMLElement>('[data-field-id="a"]')!;
    const range = document.createRange();
    range.selectNodeContents(card);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    expect(clipboardEvent('copy', card).prevented).toBe(false);
    window.getSelection()!.removeAllRanges();
  });
});
