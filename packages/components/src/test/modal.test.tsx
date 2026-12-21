import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type Declaration, type Rule } from 'postcss';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * The Modal's dialog is placed by its overlay (LAY-02).
 *
 * Radix renders `Dialog.Overlay` and `Dialog.Content` as siblings unless the
 * content is nested inside. The stylesheet made the overlay a fixed,
 * full-viewport flex box that centres its children — and the dialog was not
 * one of them. It sat in normal flow at the end of the form root, painted under
 * the overlay: in a 12-field form its top was at 848px in an 800px viewport,
 * every click hit the overlay and closed it, and the user saw a grey screen.
 *
 * jsdom lays nothing out, so this checks the two halves the browser combines:
 * the dialog is the overlay's child, and the shipped CSS makes the overlay
 * centre it above the page. `e2e/modal.spec.ts` checks the result in Chromium.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const schema: FormSchema = {
  id: 'modal-form',
  version: '1',
  settings: {},
  fields: [
    { id: 'name', name: 'name', type: 'text', props: { label: 'Name' } },
    {
      id: 'terms',
      type: 'modal',
      props: { title: 'Terms of service', triggerLabel: 'Read the terms' },
      children: [{ id: 'accept', name: 'accept', type: 'checkbox', props: { label: 'I accept' } }],
    },
  ],
};

describe('the dialog and its overlay', () => {
  it('renders the dialog inside the overlay that positions it', () => {
    render(<KraftForm schema={schema} />);
    fireEvent.click(screen.getByRole('button', { name: 'Read the terms' }));

    const dialog = screen.getByRole('dialog', { name: 'Terms of service' });
    const overlay = document.querySelector('.kwf-modal-overlay');
    expect(overlay, 'no overlay rendered').not.toBeNull();
    expect(overlay!.contains(dialog), 'the dialog is a sibling of its overlay').toBe(true);
    // Still inside the form root, so it keeps the form's theme.
    expect(dialog.closest('.kwf-root')).not.toBeNull();
  });

  it('still closes on a click outside the dialog', async () => {
    render(<KraftForm schema={schema} />);
    fireEvent.click(screen.getByRole('button', { name: 'Read the terms' }));
    const overlay = document.querySelector('.kwf-modal-overlay')!;
    // Radix starts listening for outside clicks a tick after opening, so the
    // click that opened the dialog cannot close it.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    fireEvent.pointerDown(overlay);
    fireEvent.mouseDown(overlay);
    fireEvent.pointerUp(overlay);
    fireEvent.click(overlay);

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the shipped stylesheet', () => {
  const CSS_PATH = join(__dirname, '..', '..', 'dist', 'styles.css');

  /** Every declaration of every rule whose selector names `className`. */
  function declarationsFor(className: string): Record<string, string> {
    if (!existsSync(CSS_PATH)) {
      throw new Error('dist/styles.css is missing — run `npm run build:css -w @kraftwizard/forms-components` first.');
    }
    const out: Record<string, string> = {};
    postcss.parse(readFileSync(CSS_PATH, 'utf8')).walkRules((rule: Rule) => {
      const names = rule.selectors.map((s) => s.trim());
      if (!names.some((s) => new RegExp(`\\.${className}$`).test(s))) return;
      rule.walkDecls((decl: Declaration) => {
        out[decl.prop] = decl.value;
      });
    });
    return out;
  }

  it('makes the overlay a fixed, scrollable box that centres the dialog above the page', () => {
    const overlay = declarationsFor('kwf-modal-overlay');
    expect(overlay.position).toBe('fixed');
    expect(overlay.display).toBe('flex');
    expect(overlay['justify-content']).toBe('center');
    expect(overlay['z-index']).toBe('50');
    // A dialog taller than a phone's screen scrolls instead of being cut off.
    expect(overlay['overflow-y']).toBe('auto');
  });

  it('centres the dialog vertically without pushing a tall one above the viewport', () => {
    const dialog = declarationsFor('kwf-modal');
    // Auto margins centre it when it fits and never go negative when it does
    // not, unlike `align-items: center`, which clips the top of a tall dialog.
    expect(dialog['margin-top']).toBe('auto');
    expect(dialog['margin-bottom']).toBe('auto');
  });
});

describe('a modal belongs to its form (LAY-04)', () => {
  // The dialog was portalled to a node beside the <form>, so a native submit
  // or reset button inside it had no form owner and did nothing, and Enter
  // in its inputs submitted nothing.
  const inModal = (children: FormSchema['fields'], props: Record<string, unknown> = {}): FormSchema => ({
    id: 'm',
    version: '1',
    fields: [
      {
        id: 'modal',
        type: 'modal',
        props: { title: 'Details', triggerLabel: 'Open', defaultOpen: true, ...props },
        children,
      },
    ],
  });

  it('submits the form from a Save button inside the dialog', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={inModal([
          { id: 'n', name: 'name', type: 'text', props: { label: 'Name' } },
          { id: 's', type: 'button', props: { label: 'Save', buttonType: 'submit' } },
        ])}
        handlers={{ onSubmit }}
      />
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Save' })));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ada' }));
  });

  it('resets the form from a reset button inside the dialog', async () => {
    render(
      <KraftForm
        schema={inModal([
          { id: 'n', name: 'name', type: 'text', props: { label: 'Name' } },
          { id: 'r', type: 'reset', props: { label: 'Start again' } },
        ])}
      />
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Start again' })));
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('');
  });

  it('always offers a way out, even with every close option off', () => {
    render(
      <KraftForm
        schema={inModal([{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }], {
          showCloseButton: false,
          closeOnEscape: false,
          closeOnOverlayClick: false,
        })}
      />
    );
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });
});
