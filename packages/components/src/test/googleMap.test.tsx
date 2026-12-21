import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';
import { registerGoogleMap } from '../google-map';

/**
 * The map field without an API key (FLD-09).
 *
 * It read `process.env.REACT_APP_GOOGLE_MAPS_API_KEY` during render. Vite and
 * most modern bundlers define no `process` in the browser, so with no
 * `apiKey` prop — as in the README — that threw a ReferenceError and the form
 * unmounted. And it requested the Maps script with an empty key.
 */

beforeAll(() => {
  registerAllComponents();
  registerGoogleMap();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.querySelectorAll('script').forEach((script) => script.remove());
});

const schema: FormSchema = {
  id: 'map',
  version: '1',
  fields: [
    { id: 'n', name: 'name', type: 'text', props: { label: 'Name' } },
    { id: 'm', name: 'place', type: 'googleMap', props: { label: 'Meeting point' } },
  ],
};

describe('a map field with no API key', () => {
  it('renders where the bundle defines no `process`', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('process', undefined);
    render(<KraftForm schema={schema} />);
    vi.unstubAllGlobals();
    expect(screen.getByLabelText('Name')).toBeTruthy();
    expect(screen.queryByText(/could not be shown/i)).toBeNull();
    expect(screen.getByText(/API key required/i)).toBeTruthy();
  });

  it('does not request the Maps script', () => {
    render(<KraftForm schema={schema} />);
    expect(document.querySelector('script[src*="maps.googleapis.com"]')).toBeNull();
    expect(screen.getByText(/API key required/i)).toBeTruthy();
  });
});

describe('the coordinate inputs (FLD-10)', () => {
  // Controlled through toFixed(6): "40.7" became "40.700000" on the next
  // keystroke, "-" was reverted, an empty value showed the default centre
  // while storing nothing, and editing one coordinate zeroed the other.
  const typeInto = (input: HTMLInputElement, text: string) => {
    fireEvent.focus(input);
    for (const ch of text) fireEvent.change(input, { target: { value: input.value + ch } });
  };

  it('take what is typed, and save both together', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={schema} handlers={{ onSubmit }} />);
    const lat = screen.getByLabelText('Latitude') as HTMLInputElement;
    const lng = screen.getByLabelText('Longitude') as HTMLInputElement;
    expect(lat.value).toBe('');
    expect(lng.value).toBe('');

    typeInto(lat, '40.7');
    expect(lat.value).toBe('40.7');
    fireEvent.blur(lat);
    typeInto(lng, '-3.25');
    expect(lng.value).toBe('-3.25');
    fireEvent.blur(lng);

    fireEvent.submit(lat.closest('form')!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ place: { lat: 40.7, lng: -3.25 } })));
  });

  it('change one coordinate and keep the other', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={schema} initialValues={{ place: { lat: 51.5, lng: -0.12 } }} handlers={{ onSubmit }} />);
    const lat = screen.getByLabelText('Latitude') as HTMLInputElement;
    fireEvent.focus(lat);
    fireEvent.change(lat, { target: { value: '48.85' } });
    fireEvent.keyDown(lat, { key: 'Enter' });
    fireEvent.submit(lat.closest('form')!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ place: { lat: 48.85, lng: -0.12 } })));
  });
});
