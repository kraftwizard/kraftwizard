/**
 * The address check behind the `email` rule.
 *
 * It was `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`, which backtracks quadratically on a
 * value with no second part to the domain: `a@` and 40,000 dots took 24 s on
 * a server checking a submission. This accepts exactly what that pattern did,
 * by splitting on the `@` rather than searching, and refuses an address longer
 * than SMTP carries before looking at it at all.
 */

/** The longest address SMTP carries (RFC 5321: a 256-octet path less its angle brackets). */
export const MAX_EMAIL_LENGTH = 254;

const WHITESPACE = /\s/;

export function isEmailAddress(value: string): boolean {
  if (value.length > MAX_EMAIL_LENGTH) return false;
  const at = value.indexOf('@');
  // One `@`, with something on each side.
  if (at < 1 || at !== value.lastIndexOf('@')) return false;
  if (WHITESPACE.test(value)) return false;
  // A dot in the domain with something on each side of it.
  return value.slice(at + 2, -1).includes('.');
}
