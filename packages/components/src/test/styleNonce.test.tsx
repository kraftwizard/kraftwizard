import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * A strict Content-Security-Policy allows a `<style>` element only with the
 * page's nonce. A select list renders one, and the scroll lock of selects,
 * menus and dialogs adds another; neither had a nonce, so a host had to allow
 * a hash or `'unsafe-inline'`. `<KraftForm nonce>` now reaches both.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const NONCE = 'r4nd0m';

const schema: FormSchema = {
  id: 'csp',
  version: '1',
  fields: [
    { id: 'fruit', name: 'fruit', type: 'select', props: { label: 'Fruit', options: ['Apple', 'Pear'] } },
    {
      id: 'terms',
      type: 'modal',
      props: { title: 'Terms', triggerLabel: 'Read the terms' },
      children: [{ id: 'accept', name: 'accept', type: 'checkbox', props: { label: 'I accept' } }],
    },
    { id: 'more', type: 'menu', props: { label: 'More', triggerLabel: 'More', items: [{ label: 'Docs', href: '#docs' }] } },
  ],
};

/** The `<style>` elements on the page, by whether they carry the nonce. */
const styles = () => [...document.querySelectorAll('style')].map((style) => style.getAttribute('nonce'));

describe('the style nonce', () => {
  it('reaches the select list’s style and its scroll lock', async () => {
    render(<KraftForm schema={schema} nonce={NONCE} />);
    const fruit = screen.getByRole('combobox', { name: 'Fruit' });
    await act(async () => fruit.focus());
    await act(async () => void fireEvent.keyDown(fruit, { key: 'ArrowDown' }));
    expect(screen.getByRole('listbox')).toBeTruthy();
    const added = styles();
    // The viewport's own style, and the scroll lock's.
    expect(added.length).toBeGreaterThanOrEqual(2);
    expect(added.every((nonce) => nonce === NONCE)).toBe(true);
  });

  it('reaches a dialog’s scroll lock', async () => {
    render(<KraftForm schema={schema} nonce={NONCE} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Read the terms' })));
    expect(screen.getByRole('dialog', { name: 'Terms' })).toBeTruthy();
    expect(styles().length).toBeGreaterThan(0);
    expect(styles().every((nonce) => nonce === NONCE)).toBe(true);
  });

  it('reaches a menu’s scroll lock', async () => {
    render(<KraftForm schema={schema} nonce={NONCE} />);
    await act(async () => void fireEvent.pointerDown(screen.getByRole('button', { name: /More/ }), { button: 0, pointerType: 'mouse' }));
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(styles().length).toBeGreaterThan(0);
    expect(styles().every((nonce) => nonce === NONCE)).toBe(true);
  });
});
