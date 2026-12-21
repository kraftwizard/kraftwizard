// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useEditable } from './useEditable';

describe('useEditable', () => {
  it('lets an enabled, writable field change', () => {
    const { result } = renderHook(() => useEditable({}));
    const onChange = vi.fn();
    result.current.guard(onChange)('x');
    expect(result.current.canEdit).toBe(true);
    expect(onChange).toHaveBeenCalledWith('x');
    expect(result.current.editableProps).toEqual({ 'aria-readonly': undefined, 'aria-disabled': undefined });
  });

  it.each([
    [{ readOnly: true }, { 'aria-readonly': true, 'aria-disabled': undefined }],
    [{ disabled: true }, { 'aria-readonly': undefined, 'aria-disabled': true }],
  ])('blocks changes and says why when %o', (state, aria) => {
    const { result } = renderHook(() => useEditable(state));
    const onChange = vi.fn();
    result.current.guard(onChange)('x');
    expect(result.current.canEdit).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
    expect(result.current.editableProps).toEqual(aria);
  });
});
