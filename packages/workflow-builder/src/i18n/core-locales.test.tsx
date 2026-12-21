/**
 * The forms renderer's own Spanish in the settings form. Core now fetches its
 * Spanish and French the first time a form draws in them, so a step's
 * settings showed core's English (validation messages, the components'
 * labels) for their first paint; the editor fetches them as it mounts, so they
 * have arrived before a step is opened, without adding them to its first load.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
// Read without asking for a locale: asking is what makes core fetch it.
import { locales } from '../../../core/src/engine/localeRegistry';
import { WorkflowBuilder } from '../builder/WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../builder/types';
import { leadRouting } from '../test/fixtures';

afterEach(cleanup);

describe('the settings form in Spanish', () => {
  it('has core’s Spanish before a step is opened, and shows its validation message in Spanish', async () => {
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={leadRouting()} locale="es" />);
    // Regression: nothing loaded it until a settings form drew, which showed English meanwhile.
    await waitFor(() => expect(locales.has('es')).toBe(true), { timeout: 10_000 });
    act(() => ref.current!.select('tag'));
    const settings = within(await screen.findByRole('complementary', { name: /ajustes|configuración|settings/i }));
    const name = (await settings.findAllByRole('textbox')).find((el) => el.tagName === 'INPUT' && el.getAttribute('aria-required') === 'true')!;
    fireEvent.change(name, { target: { value: '' } });
    fireEvent.blur(name);
    await waitFor(() => expect(settings.getByText('Este campo es obligatorio')).toBeTruthy());
    expect(settings.queryByText('This field is required')).toBeNull();
  }, 30_000);
});
