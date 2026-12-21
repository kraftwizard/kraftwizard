import { useT } from '../i18n';

/**
 * The first number from `from` whose name is not taken. New items were
 * numbered by count: delete `col1` from three columns and the next one added
 * was a second `col2`, sharing its data key — the same for options and
 * matrix rows.
 */
export function nextFree(make: (n: number) => string, taken: Iterable<unknown>, from: number): number {
  const used = new Set(Array.from(taken, String));
  let n = from;
  while (used.has(make(n))) n += 1;
  return n;
}

/** The values that appear more than once. */
function duplicatesOf(values: unknown[]): string[] {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const value of values.map(String)) (seen.has(value) ? twice : seen).add(value);
  return [...twice];
}

/** Said beside a list whose entries share a key: their answers cannot be told apart. */
export function DuplicateNote({ what, values }: { what: 'columns' | 'rows' | 'options'; values: unknown[] }) {
  const t = useT();
  const twice = duplicatesOf(values);
  if (twice.length === 0) return null;
  return (
    <p role="status" className="text-xs text-[var(--kwfb-warning)]">
      {t(`dup.${what}`, { values: twice.map((v) => `"${v}"`).join(', ') })}
    </p>
  );
}
