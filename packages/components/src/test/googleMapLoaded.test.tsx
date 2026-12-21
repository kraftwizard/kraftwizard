import React from 'react';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';
import { registerGoogleMap } from '../google-map';

/**
 * The map field with the Maps script loaded (FLD-31), against a stand-in
 * for `@react-google-maps/api` that records what the field hands the map.
 */

const seen = vi.hoisted(() => ({ centers: [] as unknown[], onClick: undefined as ((e: unknown) => void) | undefined }));

vi.mock('@react-google-maps/api', () => ({
  useJsApiLoader: () => ({ isLoaded: true }),
  GoogleMap: (props: { center: unknown; onClick: (e: unknown) => void; children?: React.ReactNode }) => {
    seen.centers.push(props.center);
    seen.onClick = props.onClick;
    return <div data-testid="map">{props.children}</div>;
  },
  Marker: () => null,
  Autocomplete: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

beforeAll(() => {
  registerAllComponents();
  registerGoogleMap();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  seen.centers.length = 0;
});

const schema: FormSchema = {
  id: 'map',
  version: '1',
  fields: [
    { id: 'n', name: 'name', type: 'text', props: { label: 'Name', required: true } },
    { id: 'm', name: 'place', type: 'googleMap', props: { label: 'Meeting point', apiKey: 'test-key', required: true } },
  ],
};

const latLng = (lat: number, lng: number) => ({ lat: () => lat, lng: () => lng });

describe('a loaded map field', () => {
  it('hands the map the same centre while the point is the same', async () => {
    // A new centre object each render re-centred the map, undoing a pan.
    render(<KraftForm schema={schema} />);
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    expect(seen.centers.length).toBeGreaterThan(1);
    expect(new Set(seen.centers).size).toBe(1);
  });

  it('keeps the point picked last, whichever address comes back first', async () => {
    const answers: Array<() => void> = [];
    vi.stubGlobal('google', {
      maps: {
        Geocoder: class {
          geocode(request: { location: { lat: () => number } }, done: (r: unknown, s: string) => void) {
            const where = request.location.lat();
            answers.push(() => done([{ formatted_address: `Address at ${where}` }], 'OK'));
          }
        },
      },
    });
    const onSubmit = vi.fn();
    render(<KraftForm schema={schema} handlers={{ onSubmit }} />);
    act(() => seen.onClick!({ latLng: latLng(1, 1) }));
    act(() => seen.onClick!({ latLng: latLng(2, 2) }));
    // The second answer first, then the stale first one.
    act(() => answers[1]());
    act(() => answers[0]());
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: 'Ada' } });
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    expect(onSubmit.mock.calls.at(-1)?.[0].place).toEqual({ lat: 2, lng: 2, address: 'Address at 2' });
  });

  it('is a labelled group that carries its error', async () => {
    // Its label named no element, and nothing was marked invalid.
    render(<KraftForm schema={schema} />);
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    const group = screen.getByRole('group', { name: 'Meeting point' });
    expect(group.getAttribute('aria-invalid')).toBe('true');
  });
});
