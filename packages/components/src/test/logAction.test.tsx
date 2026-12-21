import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * The `log` action and sensitive values (F-17). It printed the field's value
 * and every value in the form, so a password reached the console, and the
 * error trackers and session replays that record it, with each keystroke.
 * It now shows what an unfinished response keeps.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const log = [{ type: 'log' }];
const schema: FormSchema = {
  id: 'signup',
  version: '1.0.0',
  fields: [
    { id: 'email', name: 'email', type: 'text', props: { label: 'Email' }, actions: { onChange: log } },
    { id: 'password', name: 'password', type: 'password', props: { label: 'Password' }, actions: { onChange: log } },
    { id: 'tax', name: 'tax', type: 'text', sensitive: true, props: { label: 'Tax number' }, actions: { onChange: log } },
    {
      id: 'card',
      name: 'card',
      type: 'container',
      sensitive: true,
      children: [{ id: 'cardName', name: 'cardName', type: 'text', props: { label: 'Name on card' }, actions: { onChange: log } }],
    },
  ],
};

function type(label: string, value: string) {
  const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const printed = JSON.stringify(spy.mock.calls);
  spy.mockRestore();
  return printed;
}

describe('the log action (F-17)', () => {
  it('prints no sensitive value, the field’s own or another’s', async () => {
    render(<KraftForm schema={schema} />);
    type('Tax number', 'TAX-SECRET');
    type('Name on card', 'CARD-SECRET');
    const printed = type('Password', 'hunter2-SECRET');
    expect(printed).toContain('[sensitive]');
    expect(printed).not.toMatch(/SECRET/);
    for (const label of ['Tax number', 'Name on card']) {
      expect(type(label, `${label}-SECRET`)).not.toMatch(/SECRET/);
    }
  });

  it('still prints a field that is not sensitive, and the other values that are not', () => {
    render(<KraftForm schema={schema} />);
    type('Password', 'hunter2-SECRET');
    const printed = type('Email', 'ada@example.com');
    expect(printed).toContain('ada@example.com');
    expect(printed).not.toMatch(/SECRET/);
  });
});
