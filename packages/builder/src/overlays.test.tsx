// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';

/**
 * The designer's overlays open above the host page (F-23).
 *
 * Its dialogs, Code panel and Preview were `position: fixed` inside the
 * designer: a host header with a higher z-index covered them, and a host
 * ancestor with a `transform` pinned them to itself. They open in a layer
 * at the end of `<body>`, themed like the designer, at a z-index the host
 * sets; and the designer's own z-indexes stack inside it.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

/** The layer an element opened in: a child of `<body>`, outside the designer. */
const layerOf = (el: HTMLElement) => {
  const layer = el.closest<HTMLElement>('.kwf-builder-layer');
  expect(layer).not.toBeNull();
  expect(layer!.parentElement).toBe(document.body);
  expect(el.closest('.kwf-builder')).toBeNull();
  return layer!;
};

describe('the designer’s overlays', () => {
  it('open at the end of <body>, in the designer’s theme, direction and language, at its z-index', async () => {
    render(
      <div style={{ transform: 'translateZ(0)' }}>
        <FormBuilder store={createBuilderStore({ autosave: false })} theme="light" locale="ar" zIndex={4200} />
      </div>
    );
    for (const [open, role] of [
      [/^Preview/, 'dialog'],
      ['View code', 'dialog'],
      ['Clear form', 'alertdialog'],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: open }));
      const layer = layerOf(await screen.findByRole(role));
      expect(layer).toHaveAttribute('data-kwfb-theme', 'light');
      expect(layer).toHaveAttribute('dir', 'rtl');
      expect(layer).toHaveAttribute('lang', 'ar');
      expect(layer.style.zIndex).toBe('4200');
      fireEvent.keyDown(screen.getByRole(role), { key: 'Escape' });
      expect(screen.queryByRole(role)).toBeNull();
    }
  });

  it('are styled there, and the designer stacks its own layers inside itself', () => {
    const css = readFileSync(join(__dirname, 'styles', 'builder.css'), 'utf8');
    expect(css).toMatch(/\.kwf-builder \{\s*position: relative;[^}]*isolation: isolate;/);
    expect(css).toMatch(/\.kwf-builder-layer \{[^}]*pointer-events: auto;/);
    // Its utilities reach the layer: the Code panel's are all utilities.
    expect(readFileSync(join(__dirname, '..', 'tailwind.config.js'), 'utf8')).toContain('.kwf-builder-layer');
  });
});
