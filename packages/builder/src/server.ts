/**
 * @kraftwizard/forms-builder/server — licence verification, without the
 * `"use client"` directive the designer's entry carries, so a route handler or
 * Server Action can check a key (see @kraftwizard/forms-core/server for why).
 */
export { verifyLicense, isExemptOrigin } from './license/verify';
export type { LicenseHost, LicensePayload, LicenseProduct, LicenseStatus, VerifyLicenseOptions } from './license/verify';
