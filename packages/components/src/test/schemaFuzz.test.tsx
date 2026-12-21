import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { KraftForm, validateSchema, migrateSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';
import { randomSchema, SEEDS } from './fuzzSchemas';

/**
 * Schemas no one would write on purpose (QA-04): deep nesting, reserved
 * names, unknown types and props of the wrong type, generated from a fixed
 * seed so a failure reproduces. Checking, upgrading, rendering and submitting
 * such a schema may report problems; it must never throw out of the form.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('generated odd schemas', () => {
  it.each(SEEDS)('seed %i: checking and upgrading never throw', (seed) => {
    const schema = randomSchema(seed);
    expect(() => validateSchema(schema)).not.toThrow();
    expect(() => migrateSchema(schema)).not.toThrow();
  });

  it.each(SEEDS)('seed %i: renders and submits without throwing out of the form', async (seed) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onRenderError = vi.fn();
    const { container } = render(<KraftForm schema={randomSchema(seed)} handlers={{ onRenderError }} />);
    expect(container.querySelector('.kwf-root')).not.toBeNull();
    const form = container.querySelector('form');
    if (form) {
      await act(async () => {
        fireEvent.submit(form);
      });
    }
    // The page is still there, and no field failed: a prop of the wrong type
    // is ignored, not a field replaced by "could not be shown".
    expect(container.querySelector('.kwf-root')).not.toBeNull();
    expect(onRenderError.mock.calls.map(([error, field]) => `${field?.type}: ${String(error?.message ?? error).slice(0, 120)}`)).toEqual([]);
  });
});
