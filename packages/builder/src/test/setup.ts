import { afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { jsPDF } from 'jspdf';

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

// Under load — other suites, a CI machine running several jobs — a designer
// that mounts in half a second takes many. Every wait in these tests is for a
// condition (`findBy…`, `waitFor`) and returns as soon as it holds; this only
// lets it hold on for longer than the 1 s default before giving up. And each
// jsdom test here mounts the designer, or its panels, with every field type
// registered: real work, which gets more than the 5 s default. The node tests
// keep it, apart from those marked where they spawn or compile.
if (hasDom) {
  const { configure } = await import('@testing-library/react');
  configure({ asyncUtilTimeout: 15_000 });
  vi.setConfig({ testTimeout: 30_000 });
}

/**
 * jsPDF's Node build writes `save()`'s file into the working directory, so a
 * test that pressed Export PDF left `<form>-<timestamp>.pdf` in the package.
 * Here the file goes to a temporary folder, removed when the test file ends.
 */
const pdfDir = mkdtempSync(join(tmpdir(), 'kwf-builder-pdf-'));
type Save = (this: InstanceType<typeof jsPDF>, filename?: string, options?: { returnPromise?: boolean }) => unknown;
(jsPDF.API as unknown as { save: Save }).save = function save(filename = 'generated.pdf', options) {
  writeFileSync(join(pdfDir, basename(filename)), Buffer.from(this.output('arraybuffer')));
  return options?.returnPromise ? Promise.resolve(this) : this;
};
afterAll(() => rmSync(pdfDir, { recursive: true, force: true }));
