// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm } from '../components/KraftForm';
import { componentRegistry } from '../registry/componentRegistry';
import type { FieldComponentProps } from '../types';

/**
 * A field named like an object property gets its own error and touched
 * state, or none (SEC-09, found again by schema fuzzing in QA-04): the
 * renderer read `errors['__proto__']` as `Object.prototype` and handed it to
 * the component as the error, which React cannot render.
 */

afterEach(cleanup);

const seen: Record<string, { error: string; touched: string }> = {};
componentRegistry.register({
  type: 'ownStateProbe',
  label: 'Probe',
  category: 'static',
  isInput: false,
  component: ({ field, error, touched }: FieldComponentProps) => {
    seen[field.name ?? field.id] = { error: typeof error, touched: typeof touched };
    return null;
  },
});

describe('a field named like an object property', () => {
  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty'])('%s gets no inherited error or touched state', async (name) => {
    const { container } = render(<KraftForm schema={{ id: 'f', version: '1', fields: [{ id: 'p', name, type: 'ownStateProbe' }] }} />);
    await act(async () => {
      fireEvent.submit(container.querySelector('form')!);
    });
    expect(seen[name]).toEqual({ error: 'undefined', touched: 'undefined' });
  });
});
