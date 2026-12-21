import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * A signature is ink (FLD-11).
 *
 * Lifting the pen saved the canvas whenever a press had started, even with no
 * movement, so a tap passed `required` and read "Signed" — a blank signature
 * accepted on consent and contract forms. And the canvas redrew from the value
 * only on mount: a form reset left the old ink on screen.
 */

beforeAll(() => registerAllComponents());

/** A 2D context that records what is drawn, since jsdom has none. */
let drawn: string[] = [];
/** Each recorded call with its arguments. */
let calls: Array<[string, unknown[]]> = [];
beforeEach(() => {
  drawn = [];
  calls = [];
  const ctx = new Proxy(
    {},
    {
      get: (_target, prop) =>
        typeof prop === 'string' &&
        ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'drawImage', 'fillText', 'setTransform'].includes(prop)
          ? (...args: unknown[]) => {
              drawn.push(prop);
              calls.push([prop, args]);
            }
          : undefined,
      set: () => true,
    }
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
    () => `data:image/png;base64,${drawn.filter((op) => op === 'stroke').length}`
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, width: 400, height: 150, right: 400, bottom: 150, x: 0, y: 0, toJSON: () => ({}),
  } as DOMRect);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const schema: FormSchema = {
  id: 'sig',
  version: '1',
  fields: [
    { id: 's', name: 'signature', type: 'signature', props: { label: 'Signature', allowTypedSignature: false }, validation: [{ type: 'required' }] },
    { id: 'r', type: 'reset', props: { label: 'Start again' } },
    { id: 'go', type: 'button', props: { label: 'Submit', buttonType: 'submit' } },
  ],
};

const canvas = () => screen.getByLabelText(/Signature drawing area/) as HTMLCanvasElement;
/** What a browser sends for a mouse: the pointer event, then its mouse twin. */
const press = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number) => {
  const at = { clientX: x, clientY: y, button: 0 };
  fireEvent[type](canvas(), { ...at, pointerId: 1, isPrimary: true, pointerType: 'mouse' });
  fireEvent[type.replace('pointer', 'mouse') as 'mouseDown' | 'mouseMove' | 'mouseUp'](canvas(), at);
};

describe('the signature canvas', () => {
  it('does not take a tap for a signature', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={schema} handlers={{ onSubmit }} />);
    press('pointerDown', 50, 50);
    press('pointerUp', 50, 50);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('takes a stroke for one', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={schema} handlers={{ onSubmit }} />);
    press('pointerDown', 50, 50);
    press('pointerMove', 90, 70);
    press('pointerUp', 90, 70);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ signature: 'data:image/png;base64,1' }));
  });

  it('clears the ink when the form is reset', async () => {
    render(<KraftForm schema={schema} />);
    press('pointerDown', 50, 50);
    press('pointerMove', 90, 70);
    press('pointerUp', 90, 70);
    drawn = [];
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Start again' })));
    // The paper is laid again, and nothing drawn back on it.
    expect(drawn).toContain('fillRect');
    expect(drawn).not.toContain('drawImage');
  });
});

describe('the signature canvas on a high-density screen (FLD-11)', () => {
  // At one bitmap pixel per CSS pixel, strokes on a 2× or 3× screen were
  // drawn at half or a third of the resolution and blown up: blurry ink, and
  // a blurry PNG filed with the form.
  const atDensity = (ratio: number) => {
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: ratio });
  };
  afterEach(() => atDensity(1));

  it('sizes the bitmap by the pixel ratio and draws in CSS pixels', () => {
    atDensity(2);
    render(<KraftForm schema={schema} />);
    expect(canvas().width).toBe(800);
    expect(canvas().height).toBe(300);
    expect(canvas().style.maxWidth).toBe('400px');
    expect(calls).toContainEqual(['setTransform', [2, 0, 0, 2, 0, 0]]);
  });

  it('caps the ratio at 3', () => {
    atDensity(4);
    render(<KraftForm schema={schema} />);
    expect(canvas().width).toBe(1200);
  });

  it('puts a stroke where the pointer is', () => {
    atDensity(2);
    render(<KraftForm schema={schema} />);
    calls = [];
    press('pointerDown', 100, 40);
    press('pointerMove', 120, 60);
    expect(calls).toContainEqual(['moveTo', [100, 40]]);
    expect(calls).toContainEqual(['lineTo', [120, 60]]);
  });

  it('draws a stored signature into the drawing area, whatever density it was saved at', async () => {
    atDensity(2);
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null;
        set src(_: string) {
          queueMicrotask(() => this.onload?.());
        }
      }
    );
    render(<KraftForm schema={schema} initialValues={{ signature: 'data:image/png;base64,saved' }} />);
    await act(async () => {});
    const images = calls.filter(([name]) => name === 'drawImage').map(([, args]) => args.slice(1));
    expect(images).toContainEqual([0, 0, 400, 150]);
    vi.unstubAllGlobals();
  });
});
