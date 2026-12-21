/**
 * The licence check loads after first paint (G-37). One that can't load
 * counts as unlicensed: blocking its chunk mustn't hide the watermark.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useLicense, verifyLicense } from './index';

vi.mock('../../../../shared/license/verify', () => {
  throw new Error('blocked');
});

describe('a licence check that can’t load', () => {
  it('shows the editor as unlicensed, never as checking for ever', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = renderHook(() => useLicense('a-key'));
    // Regression: it stayed `checking`, which draws no watermark.
    await waitFor(() => expect(result.current.state).toBe('unlicensed'));
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('answers verifyLicense as unlicensed rather than throwing', async () => {
    await expect(verifyLicense('a-key', 'app.example.com', 'workflow')).resolves.toMatchObject({ state: 'unlicensed' });
  });
});
