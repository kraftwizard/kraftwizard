// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';

/**
 * The designer's accessibility, again (F-25): its inputs' borders measured
 * about 1.25:1, under WCAG 1.4.11's 3:1; focus vanished under forced
 * colours, where box-shadow rings are dropped; adding, deleting, pasting
 * and undoing told a screen reader nothing; and the narrow layout's drawers
 * neither took focus, nor closed on Escape, nor gave focus back.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const css = readFileSync(join(__dirname, 'styles', 'builder.css'), 'utf8');

/** A token's value in the dark (`:root`) or light block. */
function token(name: string, theme: 'dark' | 'light'): string {
  const block = theme === 'dark' ? css.slice(css.indexOf(':root {'), css.indexOf('[data-kwfb-theme="light"] {')) : css.slice(css.indexOf('[data-kwfb-theme="light"] {'));
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i'));
  if (!match) throw new Error(`no ${name} in the ${theme} theme`);
  return match[1];
}

function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

describe('the designer’s controls', () => {
  it.each(['dark', 'light'] as const)('have edges at 3:1 or more on every surface, %s', (theme) => {
    const edge = token('--kwfb-border-control', theme);
    for (const surface of ['--kwfb-bg-panel', '--kwfb-bg-sunken', '--kwfb-bg-raised', '--kwfb-bg-canvas', '--kwfb-bg-hover']) {
      expect(contrast(edge, token(surface, theme)), `${edge} on ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('draw those edges on their inputs, selects and text areas', () => {
    for (const selector of ['.kwf-properties-input', '.kwf-palette-search input', '.kwf-toolbar-select', '.kwf-dialog-textarea', '.kwf-properties-color-swatch']) {
      const rule = css.match(new RegExp(`\\n${selector.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`));
      expect(rule?.[1], selector).toContain('border: 1px solid var(--kwfb-border-control)');
    }
  });

  it('show focus under forced colours', () => {
    expect(css).toMatch(/@media \(forced-colors: active\) \{[^}]*:focus-visible \{\s*outline: 2px solid Highlight;/);
  });
});

const form: FormSchema = {
  id: 'spoken',
  version: '1',
  fields: [{ id: 'e', name: 'email', type: 'email', props: { label: 'Email' } }],
};

describe('changes to the form', () => {
  it('are told to a screen reader: adding, deleting, pasting, undoing', () => {
    const store = createBuilderStore({ autosave: false });
    const { container } = render(<FormBuilder store={store} initialSchema={form} />);
    const said = () => container.querySelector('.kwf-builder > [role="status"].sr-only')?.textContent?.trim();

    act(() => store.getState().insertField(store.getState().createField('text', { label: 'Phone' }), { parentId: null }));
    expect(said()).toBe('Added Phone.');
    act(() => store.getState().removeField('e'));
    expect(said()).toBe('Deleted Email.');
    act(() => store.getState().undo());
    expect(said()).toBe('Undone.');
    act(() => {
      store.getState().copyField('e');
      store.getState().pasteField();
    });
    expect(said()).toBe('Pasted Email.');
  });
});

describe('the header’s tabs, where the left panel is a drawer (AI-P0)', () => {
  it('open the drawer on what they chose, and focus goes into a panel that loads later too', async () => {
    // At 1280px in an app with a sidebar: Settings changed a closed drawer,
    // so the click showed nothing until the drawer was opened by hand.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1000, height: 600 } as DOMRect);
    const { container } = render(<FormBuilder store={createBuilderStore({ autosave: false })} initialSchema={form} />);
    const main = container.querySelector('.kwf-builder-main')!;
    expect(main).not.toHaveClass('kwf-drawer-left-open');

    const settings = screen.getByRole('button', { name: 'Settings' });
    settings.focus();
    fireEvent.click(settings);
    expect(main).toHaveClass('kwf-drawer-left-open');
    const preset = await screen.findByRole('button', { name: 'Forest' });
    const panel = preset.closest('.kwf-builder-palette')!;
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(main).not.toHaveClass('kwf-drawer-left-open');
    expect(document.activeElement).toBe(settings);
  });

  it('leave the docked layout as it is', () => {
    const { container } = render(<FormBuilder store={createBuilderStore({ autosave: false })} initialSchema={form} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tree' }));
    expect(container.querySelector('.kwf-builder-main')).not.toHaveClass('kwf-drawer-left-open');
  });
});

describe('the narrow layout’s drawers', () => {
  it('take focus when opened, close on Escape, and give focus back', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 600 } as DOMRect);
    const { container } = render(<FormBuilder store={createBuilderStore({ autosave: false })} initialSchema={form} />);
    const toggle = screen.getByRole('button', { name: 'Components panel' });
    toggle.focus();
    fireEvent.click(toggle);

    const palette = container.querySelector<HTMLElement>('.kwf-builder-palette')!;
    expect(palette).not.toHaveAttribute('inert');
    expect(palette.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(palette).toHaveAttribute('inert');
    expect(document.activeElement).toBe(toggle);

    // The inspector, opened by choosing a field, the same.
    const card = container.querySelector<HTMLElement>('[data-field-id="e"]')!;
    card.focus();
    fireEvent.keyDown(card, { key: 'Enter' });
    const inspector = container.querySelector<HTMLElement>('.kwf-builder-properties')!;
    expect(inspector.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(within(inspector).getAllByRole('tab')[0], { key: 'Escape' });
    expect(inspector).toHaveAttribute('inert');
    expect(document.activeElement).toBe(card);
  });
});
