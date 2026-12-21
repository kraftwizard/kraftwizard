/**
 * "Don't store" for personal data: when a run finishes, values at
 * paths the host marks are replaced with a SHA-256 of the value, so run
 * history can still show that two runs had the same value without keeping it.
 * Paths read like templates without braces: `form.phone`, `crm.contact.email`,
 * `items.*.ssn` (`*` matches any key or array index). The first segment is a
 * step ID — the trigger's ID also covers the run's input — or `vars`.
 */
import { canonicalJson, sha256 } from '../format/hash';

/** The prefix of a value hashed under "don't store", so a stored hash is recognisable. */
export const HASH_PREFIX = 'sha256:';

/** The stored form of a "don't store" value: `sha256:` and the SHA-256 of its canonical JSON. */
export const hashValue = (value: unknown): string => `${HASH_PREFIX}${sha256(canonicalJson(value ?? null))}`;

/** Splits `a.b.*.c` into segments; empty segments are dropped. */
export const splitPath = (path: string): string[] => path.split('.').map((s) => s.trim()).filter(Boolean);

/**
 * A copy of `value` with every match of `path` hashed. Returns the input
 * itself when nothing matched. A value that is already a hash stays as it is.
 */
export function hashAt(value: unknown, path: readonly string[]): unknown {
  return replaceAt(value, path, (v) => (typeof v === 'string' && v.startsWith(HASH_PREFIX) ? v : hashValue(v)));
}

/** A copy of `value` with every match of `path` passed through `replace`; the input itself when nothing matched. */
export function replaceAt(value: unknown, path: readonly string[], replace: (v: unknown) => unknown): unknown {
  if (!path.length) return replace(value);
  if (!value || typeof value !== 'object') return value;
  const [head, ...rest] = path;
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((v, i) => {
      if (head !== '*' && head !== String(i)) return v;
      const next = replaceAt(v, rest, replace);
      if (next !== v) changed = true;
      return next;
    });
    return changed ? out : value;
  }
  const obj = value as Record<string, unknown>;
  let out: Record<string, unknown> | null = null;
  for (const key of head === '*' ? Object.keys(obj) : Object.prototype.hasOwnProperty.call(obj, head) ? [head] : []) {
    const next = replaceAt(obj[key], rest, replace);
    if (next !== obj[key]) (out ??= { ...obj })[key] = next;
  }
  return out ?? value;
}
