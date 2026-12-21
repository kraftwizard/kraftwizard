// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { verifyLicense } from './verify';
import * as verify from './verify';
import { useLicense } from './useLicense';
import { showsBranding } from './LicenseContext';

/**
 * A licence key that is not a string (F-W3): a number or an object from
 * plain JavaScript — an env value parsed as JSON, say — threw inside the
 * check, so it never settled. The designer stayed on "checking", which shows
 * neither the watermark nor KraftWizard's branding.
 */

afterEach(() => vi.restoreAllMocks());

describe('a key that is not a string', () => {
  it('is unlicensed, not a failed check', async () => {
    for (const key of [42, { key: 'x' }, ['a.b']]) {
      await expect(verifyLicense(key as never, 'app.example.com', 'forms')).resolves.toEqual({
        state: 'unlicensed',
        reason: 'The licence key is not a string',
      });
    }
  });

  it('ends the designer’s check, which then shows the branding', async () => {
    vi.spyOn(verify, 'verifyLicense').mockRejectedValue(new TypeError('key.trim is not a function'));
    const { result } = renderHook(() => useLicense(42 as never));
    await waitFor(() => expect(result.current.state).toBe('unlicensed'));
    expect(showsBranding(42 as never, result.current)).toBe(true);
  });
});
