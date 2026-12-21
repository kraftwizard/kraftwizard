import { useEffect, useRef, useState } from 'react';
import { currentHost, verifyLicense, type LicenseStatus } from './verify';

/**
 * Verify a licence key once per mount.
 *
 * Starts in `checking` and stays there through SSR — `window` does not exist
 * there, and rendering a watermark on the server that disappears on hydration
 * is both a flash and a hydration mismatch.
 */
export function useLicense(licenseKey?: string): LicenseStatus {
  const [status, setStatus] = useState<LicenseStatus>({ state: 'checking' });
  const warned = useRef(false);

  useEffect(() => {
    let cancelled = false;

    // The protocol and Electron too, so a key can cover a file or an app.
    // A check that fails is "unlicensed", never "checking" for good: that
    // showed neither the watermark nor KraftWizard's branding.
    const check = Promise.resolve()
      .then(() => verifyLicense(licenseKey, currentHost(), 'forms'))
      .catch((): LicenseStatus => ({ state: 'unlicensed', reason: 'The licence key could not be checked' }));
    void check.then((result) => {
      if (cancelled) return;
      setStatus(result);

      // One console notice, not one per render.
      if (result.state === 'unlicensed' && !warned.current) {
        warned.current = true;
        console.warn(
          `[KraftWizard] @kraftwizard/forms-builder is unlicensed on this origin — ${result.reason}.\n` +
            'It remains fully functional for evaluation. A licence removes the watermark:\n' +
            'https://forms.kraftwizard.com/pricing'
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [licenseKey]);

  return status;
}

/**
 * Evaluation watermark.
 *
 * Deliberately unobtrusive and deliberately not removable through the public
 * API: it must be visible enough that shipping it to production is a decision,
 * and mild enough that it never obstructs evaluation. `pointer-events: none`
 * so it can never block a click on the designer underneath.
 */
export function LicenseWatermark({
  status,
  placement = 'builder',
}: {
  status: LicenseStatus;
  /** `builder`: the corner of the designer. `page`: the corner of the viewport. */
  placement?: 'builder' | 'page';
}) {
  if (status.state !== 'unlicensed') return null;

  return (
    <div
      className={placement === 'page' ? 'kwf-license-watermark kwf-license-watermark--page' : 'kwf-license-watermark'}
      role="status"
      aria-live="polite"
      title={status.reason}
    >
      {/* Not in the designer's messages, so a host cannot word the watermark away. */}
      {'Unlicensed — evaluation only'}
    </div>
  );
}
