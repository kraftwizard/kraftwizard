import { isValidElement, type ReactNode } from 'react';

/**
 * A schema value that may be drawn as content — an icon, say: text or a
 * number, or an element passed in code; anything else draws nothing.
 *
 * Schemas are JSON, and an object there (`"icon": { "name": "star" }`) was
 * handed to React as a child, which throws "Objects are not valid as a React
 * child".
 */
export function asContent(value: unknown): ReactNode {
  if (typeof value === 'string' || typeof value === 'number') return value;
  return isValidElement(value) ? value : null;
}

/** A count from a schema: a whole number between 0 and `max`, else `fallback`. */
export function asCount(value: unknown, fallback: number, max = 50): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(Math.max(Math.round(n), 0), max) : fallback;
}
