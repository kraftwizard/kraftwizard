import { vi } from 'vitest';
import { configure } from '@testing-library/react';

/**
 * jsdom gaps the designer's component tests depend on.
 *
 * The canvas renders the real field components, so it inherits every jsdom
 * requirement `@kraftwizard/forms-components` has (Radix Slider throws outright
 * without `ResizeObserver`), plus `matchMedia` for the builder's own
 * responsive drawers.
 *
 * This file is loaded for the node-environment tests too (the store and path
 * helpers), so everything here is guarded — touching `window` unguarded made
 * every one of those fail with `window is not defined`.
 */
const hasDom = typeof window !== 'undefined';

// `findBy…` and `waitFor` wait on a condition; this is only how long before they give up. The
// editor's panels and checks load lazily, and on a loaded machine a first import can take
// seconds, where testing-library's default gives up after one.
configure({ asyncUtilTimeout: 10_000 });
if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof globalThis.ResizeObserver;
}

if (!globalThis.DOMRect) {
  globalThis.DOMRect = class DOMRect {
    constructor(
      public x = 0,
      public y = 0,
      public width = 0,
      public height = 0
    ) {}
    top = 0;
    left = 0;
    bottom = 0;
    right = 0;
    static fromRect() {
      return new DOMRect();
    }
    toJSON() {
      return this;
    }
  } as unknown as typeof globalThis.DOMRect;
}

// The builder swaps its side panels for overlay drawers below 900px; report a
// desktop viewport so tests exercise the standard three-pane layout.
if (hasDom && !window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

// Radix uses these for pointer-driven controls (slider, select).
if (hasDom && !Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
}

if (hasDom && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}
