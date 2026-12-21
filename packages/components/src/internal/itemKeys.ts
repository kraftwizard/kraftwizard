import { useRef } from 'react';

/**
 * Stable React keys for the items of a list value — a repeater's items, a
 * table's rows — kept in step as items are added, removed and moved.
 *
 * Items were keyed by position, so moving one item handed its element, and
 * the focus in it, to its neighbour, and removing one shifted every element
 * after it. A change of length made elsewhere (a reset, a loaded record)
 * keys new items freshly and drops the keys of items gone.
 */
export function useItemKeys(length: number) {
  const next = useRef(0);
  const keys = useRef<string[]>([]);
  const fresh = () => `item-${next.current++}`;
  if (keys.current.length < length) {
    keys.current = [...keys.current, ...Array.from({ length: length - keys.current.length }, fresh)];
  } else if (keys.current.length > length) {
    keys.current = keys.current.slice(0, length);
  }
  return {
    keys: keys.current,
    /** Call with the change, before the value changes. */
    removed: (index: number) => {
      keys.current = keys.current.filter((_, i) => i !== index);
    },
    moved: (from: number, to: number) => {
      const order = [...keys.current];
      [order[from], order[to]] = [order[to], order[from]];
      keys.current = order;
    },
  };
}
