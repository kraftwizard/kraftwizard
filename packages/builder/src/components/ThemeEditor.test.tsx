// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import useBuilderStore from '../store';
import { ThemeEditor } from './ThemeEditor';

/**
 * The theme editor keeps a named theme and its overrides apart, and writes
 * only values that stay values (BLD-28).
 */

afterEach(cleanup);

const open = (theme: FormSchema['settings'] extends infer S ? (S extends { theme?: infer T } ? T : never) : never) => {
  useBuilderStore.getState().loadSchema({ id: 't', version: '1', settings: { theme }, fields: [] });
  render(<ThemeEditor />);
};

describe('the theme editor', () => {
  it('adjusts a named theme without spelling out its name', () => {
    // `{ ...'dark' }` wrote `{ 0: 'd', 1: 'a', 2: 'r', 3: 'k' }`.
    open('dark');
    fireEvent.change(screen.getByLabelText('Primary value'), { target: { value: '#7c3aed' } });
    expect(useBuilderStore.getState().schema.settings?.theme).toEqual({ base: 'dark', primary: '#7c3aed' });
  });

  it('refuses a value that would break out of the declaration', () => {
    open({});
    fireEvent.change(screen.getByLabelText('Primary value'), { target: { value: 'red} body{display:none}' } });
    fireEvent.change(screen.getByLabelText('Surface value'), { target: { value: 'url(https://tracker.example/p)' } });
    expect(useBuilderStore.getState().schema.settings?.theme).toEqual({});
  });

  it('gives its presets a background of their own, not the host’s (AI-P0)', () => {
    // Under a host's button reset they were bare text on the panel.
    open({});
    expect(screen.getByRole('button', { name: 'Forest' }).className).toMatch(/bg-\[var\(--kwfb-bg-surface\)\]/);
  });

  it('exports only its own tokens with safe values', () => {
    open({ primary: '#123456', border: 'red; color: blue', made_up: 'x' });
    const css = (screen.getByDisplayValue(/data-kwf-theme/) as HTMLTextAreaElement).value;
    expect(css).toContain('--kwf-primary: #123456;');
    expect(css).not.toContain('blue');
    expect(css).not.toContain('made_up');
  });
});
