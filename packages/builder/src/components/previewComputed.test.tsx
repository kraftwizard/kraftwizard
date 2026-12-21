// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach, beforeAll, vi } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { setExpressionEvaluator, hasExpressionEvaluator, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { PreviewPanel } from './PreviewPanel';
import { BuilderStoreProvider, createBuilderStore } from '../store';

/**
 * Preview computes computed fields. Core carries no evaluator and the
 * designer installed none, so a calculated field sat empty in Preview, and
 * an author took the formula for wrong.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  setExpressionEvaluator(null);
});

const schema: FormSchema = {
  id: 'calc',
  version: '1.0.0',
  fields: [
    { id: 'a', name: 'a', type: 'number', defaultValue: 2, props: { label: 'A' } },
    { id: 'total', name: 'total', type: 'number', props: { label: 'Total' }, computed: { expression: 'a * 3' } },
  ],
};

const open = () =>
  render(
    <BuilderStoreProvider value={createBuilderStore({ autosave: false })}>
      <PreviewPanel schema={schema} onClose={() => undefined} />
    </BuilderStoreProvider>
  );

describe('Preview', () => {
  it('computes a computed field, with no evaluator installed by the host', async () => {
    expect(hasExpressionEvaluator()).toBe(false);
    open();
    await waitFor(() => expect(screen.getByLabelText('Total')).toHaveValue(6));
  });

  it('keeps an evaluator the host installed', async () => {
    const own = vi.fn(() => 42);
    setExpressionEvaluator(own);
    open();
    await waitFor(() => expect(screen.getByLabelText('Total')).toHaveValue(42));
    expect(own).toHaveBeenCalled();
  });
});
