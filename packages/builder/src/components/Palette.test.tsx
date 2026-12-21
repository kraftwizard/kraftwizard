// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, act, within } from '@testing-library/react';
import { componentRegistry, registerFieldType, type FieldComponentProps } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { Palette } from './Palette';

/**
 * The palette lists the types that are registered (BLD-18).
 *
 * It was built from the components package's own `builtInDescriptors`, so
 * a type a customer registered — the documented way to extend the designer
 * — never appeared in it.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  for (const type of ['starRating', 'signaturePad', 'legacyThing', 'kwwb-internal']) componentRegistry.unregister(type);
});

const Stub = (_: FieldComponentProps) => null;

describe('the palette', () => {
  it('offers a registered custom type in its category', () => {
    registerFieldType({ type: 'starRating', component: Stub, label: 'Star rating', category: 'field' });
    render(<Palette />);
    const fields = screen.getByRole('button', { name: 'Fields' }).closest('.kwf-palette-category') as HTMLElement;
    expect(within(fields).getByRole('button', { name: /Star rating/ })).toBeInTheDocument();
  });

  it('picks up a type registered after it opened', () => {
    render(<Palette />);
    expect(screen.queryByRole('button', { name: /Signature pad/ })).toBeNull();
    act(() => registerFieldType({ type: 'signaturePad', component: Stub, label: 'Signature pad', category: 'advanced' }));
    expect(screen.getByRole('button', { name: /Signature pad/ })).toBeInTheDocument();
  });

  it('leaves out a type registered with palette: false', () => {
    // Regression: the workflow editor's settings fields showed under Other in a form designer on the same page.
    registerFieldType({ type: 'kwwb-internal', component: Stub, label: 'Workflow internal', palette: false });
    render(<Palette />);
    expect(screen.queryByRole('button', { name: /Workflow internal/ })).toBeNull();
  });

  it('puts a type of no known category under Other', () => {
    registerFieldType({ type: 'legacyThing', component: Stub, label: 'Legacy thing', category: 'legacy' as never });
    render(<Palette />);
    const other = screen.getByRole('button', { name: 'Other' }).closest('.kwf-palette-category') as HTMLElement;
    expect(within(other).getByRole('button', { name: /Legacy thing/ })).toBeInTheDocument();
  });

  it('shows only the types a filter lets through', () => {
    render(<Palette filter={(descriptor) => descriptor.type !== 'email'} />);
    expect(screen.queryByRole('button', { name: /^Email/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Phone/ })).toBeInTheDocument();
  });
});
