import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * The browser tests an input's `pattern` attribute itself as the value
 * changes, even in a `noValidate` form, so a pattern that backtracks
 * exponentially froze typing there too (SEC-05).
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const field = (pattern: string) => (
  <KraftForm schema={{ id: 'f', version: '1', fields: [{ id: 't', name: 't', type: 'text', props: { label: 'Code', pattern } }] }} />
);

describe('the native pattern attribute', () => {
  it('is left off for a pattern that could backtrack exponentially', () => {
    render(field('^(a+)+$'));
    expect(screen.getByLabelText('Code').getAttribute('pattern')).toBeNull();
  });

  it('is kept for a sound one', () => {
    render(field('^\\d{5}$'));
    expect(screen.getByLabelText('Code').getAttribute('pattern')).toBe('^\\d{5}$');
  });
});
