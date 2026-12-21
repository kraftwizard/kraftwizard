import { setNonce } from 'get-nonce';
import { useStyleNonce } from '@kraftwizard/forms-core';

/**
 * The form's style nonce, handed to Radix. A select list renders a `<style>`
 * of its own, which takes it as a prop; the scroll lock of selects, menus
 * and dialogs adds another, which reads it from `get-nonce`. Without both, a
 * strict CSP blocked them, and a host had to allow a hash or
 * `'unsafe-inline'`.
 */
export function useRadixNonce(): string | undefined {
  const nonce = useStyleNonce();
  // Set while rendering: the scroll lock adds its style when the popup
  // opens, after this. One nonce serves the whole page.
  if (nonce) setNonce(nonce);
  return nonce;
}
