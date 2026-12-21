// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { CodePanel } from './CodePanel';
import { PreviewPanel } from './PreviewPanel';
import { Dialog } from './Dialog';

/**
 * The Code and Preview overlays are modals (BLD-25): the Code panel never
 * moved focus in or kept it there, Preview had no dialog role and no way
 * back, and the Dialog refocused its first control on every keystroke when
 * given an inline `onClose`.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const schema: FormSchema = {
  id: 'm',
  version: '1',
  fields: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }],
};

/** An opener button and the panel it shows. */
function Harness({ panel }: { panel: 'code' | 'preview' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {open && panel === 'code' && <CodePanel schema={schema} onClose={() => setOpen(false)} />}
      {open && panel === 'preview' && <PreviewPanel schema={schema} onClose={() => setOpen(false)} />}
    </>
  );
}

describe.each(['code', 'preview'] as const)('the %s panel', (panel) => {
  it('takes focus, keeps it on Tab, and gives it back on Escape', () => {
    render(<Harness panel={panel} />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName();
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Tab from the last control comes back round to the first.
    const focusable = dialog.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, input, [tabindex="0"]');
    focusable[focusable.length - 1].focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe('a dialog given an inline onClose', () => {
  it('leaves focus where the user put it when it re-renders', () => {
    function Typing() {
      const [text, setText] = useState('');
      return (
        <Dialog open title="Rename" onClose={() => {}}>
          <button type="button">First</button>
          <input aria-label="Name" value={text} onChange={(e) => setText(e.target.value)} />
        </Dialog>
      );
    }
    render(<Typing />);
    const input = screen.getByLabelText('Name');
    input.focus();
    fireEvent.change(input, { target: { value: 'A' } });
    expect(document.activeElement).toBe(input);
  });
});
