import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * The rich-text toolbar by keyboard (FLD-08).
 *
 * Its buttons acted on mouse-down only, so Enter and Space did nothing —
 * lists, headings, links and quotes were out of reach without a mouse (only
 * bold, italic and underline had shortcuts); they had no focus indicator;
 * the button component was defined inside render, so React replaced every
 * button whenever the editor re-rendered and the focused one went with it;
 * and links were asked for with window.prompt.
 */

beforeAll(() => registerAllComponents());

let exec: ReturnType<typeof vi.fn>;
beforeEach(() => {
  exec = vi.fn(() => true);
  document.execCommand = exec as unknown as typeof document.execCommand;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const schema: FormSchema = {
  id: 'rt',
  version: '1',
  fields: [{ id: 'b', name: 'bio', type: 'richtext', props: { label: 'Bio' } }],
};

const toolbar = () => screen.getByRole('toolbar', { name: 'Formatting' });
const tool = (name: string) => screen.getByRole('button', { name });

describe('the rich-text toolbar', () => {
  it('runs a command from the keyboard, not only on a mouse press', () => {
    render(<KraftForm schema={schema} />);
    // Enter or Space on a focused button is a click.
    fireEvent.click(tool('Bullet List'));
    expect(exec).toHaveBeenCalledWith('insertUnorderedList', false, undefined);
  });

  it('keeps its buttons, and the focus on one, when the editor loses focus', () => {
    render(<KraftForm schema={schema} />);
    const editor = screen.getByRole('textbox', { name: 'Bio' });
    fireEvent.focus(editor);
    const quote = tool('Quote');
    quote.focus();
    fireEvent.blur(editor);
    expect(document.contains(quote)).toBe(true);
    expect(quote).toHaveFocus();
  });

  it('is one tab stop, moved through with the arrow keys', () => {
    render(<KraftForm schema={schema} />);
    const buttons = Array.from(toolbar().querySelectorAll('button'));
    expect(buttons.filter((b) => b.tabIndex === 0)).toHaveLength(1);
    buttons[0].focus();
    fireEvent.keyDown(buttons[0], { key: 'ArrowRight' });
    expect(buttons[1]).toHaveFocus();
    fireEvent.keyDown(buttons[1], { key: 'End' });
    expect(buttons[buttons.length - 1]).toHaveFocus();
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([buttons[buttons.length - 1]]);
  });

  it('asks for a link in the toolbar, not with a browser prompt', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockImplementation(() => null);
    render(<KraftForm schema={schema} />);
    await act(async () => void fireEvent.click(tool('Insert Link')));
    const address = screen.getByRole('textbox', { name: 'Link address' });
    expect(address).toHaveFocus();
    fireEvent.change(address, { target: { value: 'https://example.com' } });
    fireEvent.keyDown(address, { key: 'Enter' });
    expect(exec).toHaveBeenCalledWith('createLink', false, 'https://example.com');
    expect(prompt).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'Link address' })).toBeNull();
  });

  it('refuses a javascript: link', async () => {
    render(<KraftForm schema={schema} />);
    await act(async () => void fireEvent.click(tool('Insert Link')));
    const address = screen.getByRole('textbox', { name: 'Link address' });
    fireEvent.change(address, { target: { value: 'javascript:alert(1)' } });
    fireEvent.keyDown(address, { key: 'Enter' });
    expect(exec).not.toHaveBeenCalledWith('createLink', expect.anything(), expect.anything());
  });
});
