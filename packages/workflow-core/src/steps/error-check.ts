/**
 * The HTTP step's check for APIs that answer 200 with an error:
 * `ok = false`, `error`, or `result.status != "success"` — a path into the
 * response body, and optionally a value it must or mustn't equal. Shared by
 * `validate()` and the handler in ./steps.
 */

/** A parsed check: the body path, and the comparison, if any. */
export interface ErrorCheck {
  path: string[];
  op?: '=' | '!=';
  value?: unknown;
}

const CHECK = /^\s*([A-Za-z_$][\w$]*(?:\.[\w$]+)*)\s*(?:(!?=)\s*([^=\s].*?))?\s*$/;

/** The check `text` describes, or null when it can't be read. */
export function parseErrorCheck(text: string): ErrorCheck | null {
  const m = CHECK.exec(text);
  if (!m) return null;
  if (!m[2]) return { path: m[1].split('.') };
  let value: unknown = m[3];
  try {
    value = JSON.parse(m[3]);
  } catch {
    // Bare text compares as text.
  }
  return { path: m[1].split('.'), op: m[2] as '=' | '!=', value };
}

/**
 * Whether a body fails the check, and the error to report: the value at the
 * path when it is text, else the body's `error` or `message`.
 */
export function bodyError(check: ErrorCheck, body: unknown): string | null {
  let v: unknown = body;
  for (const k of check.path) v = v && typeof v === 'object' && Object.prototype.hasOwnProperty.call(v, k) ? (v as Record<string, unknown>)[k] : undefined;
  const failed = check.op === '=' ? v === check.value : check.op === '!=' ? v !== check.value : v != null && v !== false && v !== '' && v !== 0;
  if (!failed) return null;
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const detail = [v, b.error, (b.error as Record<string, unknown> | undefined)?.message, b.message].find((x) => typeof x === 'string' && x);
  return String(detail ?? `${check.path.join('.')} is ${JSON.stringify(v) ?? 'missing'}`).slice(0, 200);
}
