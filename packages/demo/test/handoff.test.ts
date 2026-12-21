// @vitest-environment jsdom
import { StrictMode, createElement, type ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILDER_HANDOFF_KEY, openInBuilder, useBuilderHandoff } from '../src/components/site/handoff';

/**
 * "Open in the builder" on the examples page hands the form over through
 * sessionStorage. On `next dev` (StrictMode) the builder ran its effect twice:
 * the first took the form out of storage, the second found nothing, and the
 * builder showed an empty "New Form".
 */

const schema = { id: 'invoice', version: '1.0.0', fields: [{ id: 'n', name: 'n', type: 'text' }] };
const strict = ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children);

afterEach(() => sessionStorage.clear());

describe('the form handed to the builder', () => {
  it('opens under StrictMode, which runs the effect twice', async () => {
    openInBuilder(schema);
    const { result } = renderHook(() => useBuilderHandoff(), { wrapper: strict });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.schema).toEqual(schema);
  });

  it('opens once: storage is emptied, so a later visit opens the draft', async () => {
    openInBuilder(schema);
    renderHook(() => useBuilderHandoff(), { wrapper: strict });
    await waitFor(() => expect(sessionStorage.getItem(BUILDER_HANDOFF_KEY)).toBeNull());
    const { result } = renderHook(() => useBuilderHandoff(), { wrapper: strict });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.schema).toBeUndefined();
  });

  it('is ready with no form when none was handed over', async () => {
    const { result } = renderHook(() => useBuilderHandoff());
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.schema).toBeUndefined();
  });
});
