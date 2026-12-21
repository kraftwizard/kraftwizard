import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { KraftForm, type FieldDefinition, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';
// Spanish and French from the first render, as an app that wants them
// there imports them; without it they load on first use.
import '@kraftwizard/forms-core/locales';

/**
 * A schema with no submit button rendered no way to send the form, so every
 * host added one of its own, after checking for the schema's. `<KraftForm>`
 * now draws one when no field submits the form.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const form = (fields: FieldDefinition[], settings: FormSchema['settings'] = {}): FormSchema => ({ id: 'f', version: '1', settings, fields });
const email: FieldDefinition = { id: 'e', name: 'email', type: 'email', props: { label: 'Email' } };

describe('the default Submit button', () => {
  it('is drawn when the schema has none, and submits the form', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={form([email])} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    expect(onSubmit).toHaveBeenCalledWith({ email: 'ada@example.com' });
  });

  it('takes a label, follows the locale, and can be turned off', () => {
    render(<KraftForm schema={form([email])} submitLabel="Send" />);
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('type', 'submit');
    cleanup();
    render(<KraftForm schema={form([email], { locale: 'fr' })} />);
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeTruthy();
    cleanup();
    render(<KraftForm schema={form([email])} submitLabel={false} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is not drawn beside a submit button of the schema’s own, even one that only takes the type’s default', () => {
    render(<KraftForm schema={form([email, { id: 'b', type: 'button', props: { label: 'Join' } }])} />);
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Join']);
  });

  it('is drawn beside a button that does not submit', () => {
    render(<KraftForm schema={form([email, { id: 'b', type: 'button', props: { label: 'Help', buttonType: 'button' } }])} />);
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Help', 'Submit']);
  });

  it('is not drawn for a wizard, whose last step submits', () => {
    render(
      <KraftForm
        schema={form([
          {
            id: 'w',
            type: 'wizard',
            props: {},
            children: [{ id: 's1', type: 'wizardStep', props: { label: 'One' }, children: [email] }],
          },
        ])}
      />
    );
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Finish' })).toBeTruthy();
  });

  it('is not drawn for a form with nothing to fill in', () => {
    render(<KraftForm schema={form([{ id: 'h', type: 'heading', props: { content: 'Thanks' } }])} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
