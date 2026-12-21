import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import { useLicense, LicenseWatermark } from './useLicense';
import type { LicenseStatus } from './verify';

/**
 * The licence status of the designer around a component: set by
 * `<FormBuilder>` and by `<BuilderLicense>`, `null` outside both.
 */
export const LicenseContext = createContext<LicenseStatus | null>(null);

/**
 * Whether the designer shows KraftWizard's own branding: its mark and name in
 * the header, its name in prompts and in generated code. A licensed designer
 * shows none, as it is part of the host's product. Licensed means a key was
 * given and covers this host; while it is checked the branding stays hidden,
 * so a licensed designer never flashes it. On local addresses, which need no
 * key, a key given still hides it, as it will in production.
 */
export function showsBranding(licenseKey: string | undefined, status: LicenseStatus): boolean {
  return !licenseKey || status.state === 'unlicensed';
}

/** `showsBranding` for the designer around a component; `true` outside one. */
export const BrandingContext = createContext(true);

export interface BuilderLicenseProps {
  /** Commercial licence key, as for `<FormBuilder licenseKey>`. */
  licenseKey?: string;
  children?: ReactNode;
}

/**
 * The licence for a designer composed from the exported building blocks —
 * `Palette`, `Canvas`, `PropertiesPanel` and the rest — instead of
 * `<FormBuilder>`. Verifies the key once and shows one evaluation watermark
 * when it does not cover the origin:
 *
 * ```tsx
 * <BuilderLicense licenseKey={key}>
 *   <Palette />
 *   <Canvas />
 *   <PropertiesPanel />
 * </BuilderLicense>
 * ```
 */
export function BuilderLicense({ licenseKey, children }: BuilderLicenseProps) {
  const status = useLicense(licenseKey);
  return (
    <LicenseContext.Provider value={status}>
      <BrandingContext.Provider value={showsBranding(licenseKey, status)}>
        {children}
        <LicenseWatermark status={status} placement="page" />
      </BrandingContext.Provider>
    </LicenseContext.Provider>
  );
}

/** A building block used outside any licence checks one of its own. */
function StandaloneLicense() {
  const status = useLicense(undefined);
  return <LicenseWatermark status={status} placement="page" />;
}

/**
 * An exported building block that carries the licence check with it.
 *
 * The check and the watermark lived only in `<FormBuilder>`, while its parts
 * were public exports: a designer composed from them ran unlicensed and
 * unmarked on any domain. Inside `<FormBuilder>` or `<BuilderLicense>` the
 * block relies on that licence; on its own it checks for itself, so without a
 * key it shows the watermark on any origin that is not local.
 */
export function withLicense<P extends object>(Component: ComponentType<P>, name: string): ComponentType<P> {
  function Licensed(props: P) {
    const provided = useContext(LicenseContext);
    return (
      <>
        <Component {...props} />
        {provided === null ? <StandaloneLicense /> : null}
      </>
    );
  }
  Licensed.displayName = name;
  return Licensed;
}
