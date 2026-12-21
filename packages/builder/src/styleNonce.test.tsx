// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore from './store';
import { FormBuilder } from './FormBuilder';

/**
 * `<FormBuilder nonce>` reaches the forms it renders, as `<KraftForm nonce>`
 * does: a select opened in the preview adds `<style>` elements, which a
 * strict Content-Security-Policy blocked without the page's nonce.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const schema: FormSchema = {
  id: 'csp',
  version: '1',
  settings: {},
  fields: [{ id: 'fruit', name: 'fruit', type: 'select', props: { label: 'Fruit', options: ['Apple', 'Pear'] } }],
};

describe('the builder’s style nonce', () => {
  it('reaches a select opened in the preview', async () => {
    render(<FormBuilder store={useBuilderStore} initialSchema={schema} nonce="b1ld3r" autosave={false} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Preview' })));
    const preview = screen.getByRole('dialog');
    const fruit = within(preview).getByRole('combobox', { name: 'Fruit' });
    await act(async () => fruit.focus());
    await act(async () => void fireEvent.keyDown(fruit, { key: 'ArrowDown' }));
    expect(screen.getByRole('listbox')).toBeTruthy();
    const nonces = [...document.querySelectorAll('style')].map((style) => style.getAttribute('nonce'));
    expect(nonces.length).toBeGreaterThan(0);
    expect(nonces.every((nonce) => nonce === 'b1ld3r')).toBe(true);
  });
});
