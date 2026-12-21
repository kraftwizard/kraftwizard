// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';

/**
 * Light or dark for the forms in the designer (AI-P0): `<KraftForm>` takes a
 * `colorScheme`, and the canvas and Preview had none, so in a host with its
 * own scheme they followed the device instead: dark forms in a light app.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const form: FormSchema = { id: 'scheme', version: '1', fields: [{ id: 'a', name: 'a', type: 'text', props: { label: 'A' } }] };

async function open(props: Partial<Parameters<typeof FormBuilder>[0]> = {}) {
  const { container } = render(<FormBuilder store={createBuilderStore({ autosave: false })} initialSchema={form} {...props} />);
  const canvas = container.querySelector('.kwf-canvas-form .kwf-root, .kwf-builder-canvas .kwf-root');
  fireEvent.click(screen.getByRole('button', { name: /^Preview/ }));
  const preview = (await screen.findByRole('dialog')).querySelector('.kwf-root');
  return { canvas, preview };
}

describe('colorScheme', () => {
  it('reaches the form on the canvas and in Preview', async () => {
    const { canvas, preview } = await open({ colorScheme: 'dark' });
    expect(canvas).toHaveAttribute('data-kwf-color-scheme', 'dark');
    expect(preview).toHaveAttribute('data-kwf-color-scheme', 'dark');
  });

  it('is its own thing, not the designer’s chrome', async () => {
    const { canvas, preview } = await open({ theme: 'dark', colorScheme: 'light' });
    expect(canvas).toHaveAttribute('data-kwf-color-scheme', 'light');
    expect(preview).toHaveAttribute('data-kwf-color-scheme', 'light');
    expect(within(document.body).getByRole('dialog').closest('.kwf-builder-layer')).toHaveAttribute('data-kwfb-theme', 'dark');
  });

  it('left unset, leaves the forms to the device', async () => {
    const { canvas, preview } = await open();
    expect(canvas).not.toHaveAttribute('data-kwf-color-scheme');
    expect(preview).not.toHaveAttribute('data-kwf-color-scheme');
  });
});
