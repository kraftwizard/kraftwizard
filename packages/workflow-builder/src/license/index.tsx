/**
 * The licence check, shared with the forms builder: the same verification
 * code and key ring (`sdk/shared/license`), bundled into each builder. A key
 * unlocks this builder only when its `product` is `workflow` or `suite`.
 */
import { useEffect, useRef, useState } from 'react';
import type { LicenseHost, LicenseStatus, VerifyLicenseOptions } from '../../../../shared/license/verify';

export type { LicenseHost, LicensePayload, LicenseStatus } from '../../../../shared/license/verify';

// The check and its P-256 code load with the first check, after first paint, not with the editor (G-37: room up front).
const load = () => import('../../../../shared/license/verify');

/**
 * Verifies a licence key: the shared check (`sdk/shared/license`), loaded
 * the first time. Never throws: a check that can't load is `unlicensed`.
 */
export function verifyLicense(key: string | undefined, host: string | LicenseHost, product: 'forms' | 'workflow', trust?: string | VerifyLicenseOptions): Promise<LicenseStatus> {
  return load()
    .catch(load)
    .then(
      (m) => m.verifyLicense(key, host, product, trust),
      (): LicenseStatus => ({ state: 'unlicensed', reason: 'the licence check couldn’t load' })
    );
}

/**
 * Verifies a licence key once per mount. Starts in `checking` and stays there
 * through SSR, so the watermark never flashes in on hydration.
 */
export function useLicense(licenseKey?: string): LicenseStatus {
  const [status, setStatus] = useState<LicenseStatus>({ state: 'checking' });
  const warned = useRef(false);

  useEffect(() => {
    let cancelled = false;
    // The protocol and Electron too, so a key can cover a file or an app (G-34).
    // A check that can't load counts as unlicensed, so blocking its chunk can't hide the watermark; the editor works either way.
    void load()
      .catch(load)
      .then(
        (m) => m.verifyLicense(licenseKey, m.currentHost(), 'workflow'),
        (): LicenseStatus => ({ state: 'unlicensed', reason: 'the licence check couldn’t load' })
      )
      .then((result) => {
        if (cancelled) return;
        setStatus(result);
        if (result.state === 'unlicensed' && !warned.current) {
          warned.current = true;
          console.warn(
            `[KraftWizard] @kraftwizard/workflow-builder is unlicensed on this origin — ${result.reason}.\n` +
              'It remains fully functional for evaluation. A licence removes the watermark: https://workflow.kraftwizard.com/pricing'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [licenseKey]);

  return status;
}

/** The evaluation watermark: visible, never blocking a click, not removable through the API. */
export function LicenseWatermark({ status, label }: { status: LicenseStatus; label: string }) {
  if (status.state !== 'unlicensed') return null;
  return (
    <div className="kwwb-unlicensed" role="status" aria-live="polite" title={status.reason}>
      {label}
    </div>
  );
}
