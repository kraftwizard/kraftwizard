import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * PatternFormat keeps what was typed, not what the mask printed (FLD-02).
 *
 * The raw value was recovered by stripping everything but letters and digits
 * from the *formatted* text, so a mask's own literal digits were read back as
 * typed ones: 5551234567 typed into `+1 (###) ###-####` displayed
 * `+1 (111) 111-1115` and submitted `1111111115` (probe F3). Slots also took
 * letters, a half-typed number passed `required`, and the caret jumped to the
 * end on every edit.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const US = '+1 (###) ###-####';

function patternForm(props: Record<string, unknown> = {}): FormSchema {
  return {
    id: 'pattern-form',
    version: '1',
    settings: {},
    fields: [
      { id: 'phone', name: 'phone', type: 'patternFormat', props: { label: 'Phone', format: US, ...props } },
      { id: 'submit', type: 'button', props: { label: 'Submit', buttonType: 'submit' } },
    ],
  };
}

function renderPattern(props: Record<string, unknown> = {}, initialValues?: Record<string, unknown>) {
  const onSubmit = vi.fn();
  const onError = vi.fn();
  render(<KraftForm schema={patternForm(props)} initialValues={initialValues} handlers={{ onSubmit, onError }} />);
  const input = screen.getByLabelText(/Phone/) as HTMLInputElement;
  return { input, onSubmit, onError };
}

/** Type one character at a time at the end, as a user does. */
function typeChars(input: HTMLInputElement, text: string) {
  for (const ch of text) {
    fireEvent.change(input, { target: { value: input.value + ch } });
  }
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  });
}

describe('a mask with literal digits (probe F3)', () => {
  it('shows and submits the digits typed, not the mask’s own', async () => {
    const { input, onSubmit } = renderPattern();
    input.focus();
    typeChars(input, '5551234567');

    expect(input.value).toBe('+1 (555) 123-4567');
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ phone: '5551234567' });
  });

  it.each([
    ['plain digits', '5551234567'],
    ['the formatted number', '+1 (555) 123-4567'],
    ['E.164', '+15551234567'],
    ['digits with the country code', '15551234567'],
    ['spaced digits', '555 123 4567'],
  ])('reads a pasted value written as %s', (_name, pasted) => {
    const { input } = renderPattern();
    input.focus();
    fireEvent.change(input, { target: { value: pasted } });
    expect(input.value).toBe('+1 (555) 123-4567');
  });

  it('shows a stored value through the mask, on the server too', () => {
    const html = renderToString(
      <KraftForm schema={patternForm()} initialValues={{ phone: '5551234567' }} />
    );
    expect(html).toContain('value="+1 (555) 123-4567"');
  });
});

describe('what a slot accepts', () => {
  it('takes digits only by default, and asks for the numeric keyboard', () => {
    const { input } = renderPattern();
    input.focus();
    typeChars(input, '55a5b');
    expect(input.value).toBe('+1 (555) ');
    expect(input).toHaveAttribute('inputmode', 'numeric');
  });

  it('takes letters too when the mask allows them', () => {
    const { input } = renderPattern({ format: '### ###', accept: 'alphanumeric' });
    input.focus();
    typeChars(input, 'SW1A1A');
    expect(input.value).toBe('SW1 A1A');
    expect(input).toHaveAttribute('inputmode', 'text');
  });

  it('never reads an alphanumeric mask character back as input', async () => {
    // A "0" for empty positions would be read back as typed zeros.
    const { input, onSubmit } = renderPattern({ format: '####', mask: '0', allowEmptyFormatting: true });
    input.focus();
    typeChars(input, '1234');
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ phone: '1234' });
  });
});

describe('completeness', () => {
  it('rejects a half-typed value', async () => {
    const { input, onSubmit, onError } = renderPattern();
    input.focus();
    typeChars(input, '55512');
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith({ phone: expect.any(String) });
  });

  it('accepts an empty optional value', async () => {
    const { onSubmit } = renderPattern();
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ phone: '' });
  });
});

describe('editing in the middle', () => {
  it('keeps the caret after the character just typed', () => {
    const { input } = renderPattern({}, { phone: '5551234567' });
    input.focus();
    // Insert "9" after "+1 (555) " — display index 9.
    const typed = '+1 (555) 9123-4567';
    fireEvent.change(input, { target: { value: typed } });

    expect(input.value).toBe('+1 (555) 912-3456');
    expect(input.selectionStart).toBe(10);
  });

  it('deletes the digit before a separator when Backspace lands on the separator', () => {
    const { input } = renderPattern({}, { phone: '555' });
    input.focus();
    expect(input.value).toBe('+1 (555) ');
    // Backspace removes the trailing space; nothing would change otherwise.
    fireEvent.keyDown(input, { key: 'Backspace' });
    fireEvent.change(input, { target: { value: '+1 (555)' } });
    expect(input.value).toBe('+1 (55');
  });
});
