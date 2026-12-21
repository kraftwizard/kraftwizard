/**
 * Condition rows for If / else and Filter: a value, a comparison
 * and, unless the comparison is unary, a value to compare with. Both sides are
 * templates, so `{{score.value}}` and `70` both work.
 */

/** One row of an If / else or Filter: a left value, a comparison and a right value. */
export interface Condition {
  left: string;
  op: OperatorId;
  right?: string;
}

/** The comparisons a condition row can use. */
export type OperatorId =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'empty'
  | 'notEmpty';

/** A comparison as the editor lists it: its ID, label and, where there is one, its expression symbol. */
export interface Operator {
  id: OperatorId;
  label: string;
  /** The same comparison written as an expression, where there is one. */
  symbol?: string;
  unary?: boolean;
}

/** Every comparison, in the order the editor lists them. */
export const OPERATORS: Operator[] = [
  { id: 'eq', label: 'is', symbol: '==' },
  { id: 'neq', label: 'is not', symbol: '!=' },
  { id: 'gt', label: 'is greater than', symbol: '>' },
  { id: 'gte', label: 'is at least', symbol: '>=' },
  { id: 'lt', label: 'is less than', symbol: '<' },
  { id: 'lte', label: 'is at most', symbol: '<=' },
  { id: 'contains', label: 'contains' },
  { id: 'notContains', label: 'does not contain' },
  { id: 'startsWith', label: 'starts with' },
  { id: 'endsWith', label: 'ends with' },
  { id: 'empty', label: 'is empty', unary: true },
  { id: 'notEmpty', label: 'is not empty', unary: true },
];

const BY_ID = new Map(OPERATORS.map((o) => [o.id, o]));
/** Whether a value is the ID of a known comparison. */
export const isOperator = (id: unknown): id is OperatorId => typeof id === 'string' && BY_ID.has(id as OperatorId);

/** Nothing, or text of only spaces. */
const isBlank = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '');

/**
 * Whether a value is empty, as forms read it: nothing, text of only spaces, a
 * list of only blank values (`['  ']`, `['', null]`), or a record with no
 * keys. A list holding a record isn't empty, even a blank row: a form's
 * repeater showing its starter row has an entry.
 */
const isEmptyValue = (v: unknown) => isBlank(v) || (Array.isArray(v) ? v.every(isBlank) : typeof v === 'object' && Object.keys(v as object).length === 0);

/** Numbers compare as numbers when both sides look like numbers; otherwise as text. */
function comparable(a: unknown, b: unknown): [number, number] | [string, string] {
  const na = typeof a === 'number' ? a : typeof a === 'string' && a.trim() !== '' ? Number(a) : NaN;
  const nb = typeof b === 'number' ? b : typeof b === 'string' && b.trim() !== '' ? Number(b) : NaN;
  if (Number.isFinite(na) && Number.isFinite(nb)) return [na, nb];
  return [String(a ?? ''), String(b ?? '')];
}

/** Whether one comparison holds, given both sides' values. */
export function compare(op: OperatorId, left: unknown, right: unknown): boolean {
  switch (op) {
    case 'empty':
      return isEmptyValue(left);
    case 'notEmpty':
      return !isEmptyValue(left);
    case 'contains':
      return Array.isArray(left) ? left.some((x) => String(x) === String(right)) : String(left ?? '').includes(String(right ?? ''));
    case 'notContains':
      return !compare('contains', left, right);
    case 'startsWith':
      return String(left ?? '').startsWith(String(right ?? ''));
    case 'endsWith':
      return String(left ?? '').endsWith(String(right ?? ''));
    default: {
      const [a, b] = comparable(left, right);
      if (op === 'eq') return a === b;
      if (op === 'neq') return a !== b;
      if (op === 'gt') return a > b;
      if (op === 'gte') return a >= b;
      if (op === 'lt') return a < b;
      return a <= b;
    }
  }
}

/** Whether the rows hold, joined by all or any. A row with an empty left side is ignored. */
export function evaluateConditions(
  conditions: Condition[],
  logic: 'all' | 'any',
  valueOf: (template: string) => unknown
): boolean {
  const rows = (conditions ?? []).filter((c) => c && String(c.left ?? '').trim() !== '');
  if (!rows.length) return true;
  const results = rows.map((c) => compare(c.op, valueOf(c.left), BY_ID.get(c.op)?.unary ? undefined : valueOf(c.right ?? '')));
  return logic === 'any' ? results.some(Boolean) : results.every(Boolean);
}
