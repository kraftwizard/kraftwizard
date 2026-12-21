// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';

/**
 * The drag overlay in the designer's theme (F-W3).
 *
 * The chip that follows the pointer while a palette item is dragged
 * rendered beside the designer's element, outside its `data-kwfb-theme`, so
 * a light designer dragged a dark chip. Since F-23 it renders in the
 * designer's overlay layer, which takes the designer's theme, direction and
 * language; this holds it there.
 */

beforeAll(() => {
  registerAllComponents();
  // jsdom has no PointerEvent, and dnd-kit's pointer sensor reads `isPrimary`
  // and `button` from one.
  if (!('PointerEvent' in window)) {
    class PointerEvent extends MouseEvent {
      isPrimary: boolean;
      pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.isPrimary = init.isPrimary ?? true;
        this.pointerId = init.pointerId ?? 1;
      }
    }
    Object.assign(window, { PointerEvent });
  }
});
afterEach(cleanup);

describe('the drag overlay', () => {
  it('takes the designer’s theme', async () => {
    render(<FormBuilder store={createBuilderStore({ autosave: false })} theme="light" locale="he" />);
    const item = screen.getAllByRole('button', { name: /^Text/ })[0];
    // A pointer drag, past the 5px it takes to start one.
    await act(async () => {
      fireEvent.pointerDown(item, { isPrimary: true, button: 0, clientX: 10, clientY: 10 });
      fireEvent.pointerMove(document, { isPrimary: true, clientX: 60, clientY: 60 });
    });
    const chip = document.querySelector<HTMLElement>('.kwf-drag-overlay');
    expect(chip).not.toBeNull();
    const themed = chip!.closest('[data-kwfb-theme]');
    expect(themed).toHaveAttribute('data-kwfb-theme', 'light');
    expect(chip!.closest('[dir]')).toHaveAttribute('dir', 'rtl');
    await act(async () => {
      fireEvent.pointerUp(document, { isPrimary: true, clientX: 60, clientY: 60 });
    });
  });
});
