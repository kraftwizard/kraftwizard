/**
 * A run error in the screen's language by its code, apart from the
 * shipped catalogue, so a screen that brings its own strings (the ops
 * screens) can show one without loading the editor's.
 */
import type { Translate } from './translate';

/** How each code's message gives its details: see `./errors/en`. */
export type ErrorDetails = Record<string, { re?: RegExp; more?: true }>;
let details: ErrorDetails = {};

/** Registers the patterns, loaded with the English error strings. */
export function setErrorDetails(d: ErrorDetails): void {
  details = d;
}

/**
 * A run or step error in the screen's language: `err.<code>`, or
 * `err.<prefix>.*` for a code such as `http.404`, filled in with the details
 * its message gives; the message as it is when there is no string, or the
 * string needs a detail the message doesn't give. `detail` is the message,
 * when it says more than the string.
 */
export function errorText(t: Translate, e: { code?: string; message?: string } | null | undefined): { text: string; detail?: string } {
  const message = e?.message ?? '';
  const code = String(e?.code ?? '');
  const dot = code.indexOf('.');
  // Codes are dotted, as `http.404` is; `err.part` and `err.retry` are the editor's own strings.
  if (dot < 1) return { text: message };
  const key = t(`err.${code}`, null, '') ? code : t(`err.${code.slice(0, dot)}.*`, null, '') ? `${code.slice(0, dot)}.*` : '';
  const d = details[key] ?? {};
  const m = d.re?.exec(message);
  if (!key || (d.re && !m)) return { text: message };
  const text = t(`err.${key}`, { ...m?.groups, code: code.slice(dot + 1) });
  if (/\{\w+\}/.test(text)) return { text: message };
  // In English the message itself is the fuller sentence.
  if (d.more && t.locale === 'en' && message) return { text: message };
  return d.more && message && message !== text ? { text, detail: message } : { text };
}

