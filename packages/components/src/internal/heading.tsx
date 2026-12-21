import type { ReactNode } from 'react';

/**
 * A heading at the level a schema asks for (`headingLevel`, 2–6), else
 * `fallback`.
 *
 * Containers drew a fixed `<h3>` (a wizard step an `<h4>`), whatever the page
 * around the form: under a page whose own sections are `<h2>`s that was
 * right, under an `<h1>` it skipped a level, and a panel inside a panel sat
 * at the same level as its parent.
 */
export function levelOf(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 2 && n <= 6 ? n : fallback;
}

export function Heading({ level, className, id, children }: { level: number; className?: string; id?: string; children: ReactNode }) {
  const Tag = `h${Math.min(Math.max(level, 2), 6)}` as 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  return (
    <Tag className={className} id={id}>
      {children}
    </Tag>
  );
}
