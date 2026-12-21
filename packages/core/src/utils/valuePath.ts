/**
 * Reading and writing values by path.
 *
 * Almost every value sits at the top level of the form's values, under its
 * key. The fields of an embedded form are the exception: they live in a
 * record under the embed's own key, `{ billing: { street } }`, so the same
 * section embedded twice keeps two sets of values. A path is the list of keys
 * to that value, never a dotted string — a key may itself contain a dot.
 */

export type Values = Record<string, unknown>;

/** A plain record: what a section's value is. */
export function isRecord(value: unknown): value is Values {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Whether `record` holds `key` itself. Keys are field names, and a field may
 * be named `constructor` or `toString`: read through the prototype chain,
 * those found the Object function before any value was set.
 */
export function hasOwn(record: Values, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/**
 * `record[key]` if `record` holds `key` itself, else `undefined`: a field
 * named `__proto__` or `constructor` read `Object.prototype` or the Object
 * function where it had no entry yet.
 */
export function readOwn<T>(record: Record<string, T>, key: string): T | undefined {
  return hasOwn(record, key) ? record[key] : undefined;
}

/**
 * Set `key` on `record` as a plain property. Assigning `__proto__` replaced
 * the record's prototype instead of storing a value.
 */
export function writeOwn(record: Values, key: string, value: unknown): void {
  Object.defineProperty(record, key, { value, writable: true, enumerable: true, configurable: true });
}

/** The value at `path`, or `undefined` when any step is missing. */
export function getIn(values: Values, path: readonly string[]): unknown {
  let current: unknown = values;
  for (const key of path) {
    if (!isRecord(current) || !hasOwn(current, key)) return undefined;
    current = current[key];
  }
  return current;
}

/** Whether every step of `path` exists, even when the value there is `undefined`. */
export function hasIn(values: Values, path: readonly string[]): boolean {
  let current: unknown = values;
  for (const key of path) {
    if (!isRecord(current) || !hasOwn(current, key)) return false;
    current = current[key];
  }
  return true;
}

/**
 * A copy of `values` with `value` at `path`, copying each record on the way
 * down and creating any that are missing. Nothing passed in is mutated.
 */
export function setIn(values: Values, path: readonly string[], value: unknown): Values {
  const [key, ...rest] = path;
  if (rest.length === 0) return { ...values, [key]: value };
  const child = hasOwn(values, key) && isRecord(values[key]) ? (values[key] as Values) : {};
  return { ...values, [key]: setIn(child, rest, value) };
}

/**
 * The values a field inside a section sees: the form's, with each enclosing
 * section's own record laid over them, innermost last. A condition written
 * inside an embedded form names its sibling fields by their own keys, and can
 * still reach a field of the host form by a key the section does not use.
 */
export function overlaySections(values: Values, sectionPath: readonly string[]): Values {
  let merged = values;
  let record: unknown = values;
  for (const key of sectionPath) {
    record = isRecord(record) ? record[key] : undefined;
    if (isRecord(record)) merged = { ...merged, ...record };
  }
  return merged;
}

/**
 * A copy of `values` without the value at `path`, copying each record on the
 * way down. Returns `values` itself when there is nothing there to remove.
 */
export function deleteIn(values: Values, path: readonly string[]): Values {
  const [key, ...rest] = path;
  if (!Object.prototype.hasOwnProperty.call(values, key)) return values;
  if (rest.length === 0) {
    const copy = { ...values };
    delete copy[key];
    return copy;
  }
  const child = values[key];
  if (!isRecord(child)) return values;
  const next = deleteIn(child, rest);
  return next === child ? values : { ...values, [key]: next };
}
