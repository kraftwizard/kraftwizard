import { createContext, useContext } from 'react';
import { shared } from '../utils/singleton';

/**
 * The section of an embedded form that fields are rendering in.
 *
 * An embedded form's fields hold their values in a record under the embed's
 * key — `{ billing: { street } }` — so the same section can be embedded twice
 * (billing and shipping) without the two copies sharing values. Inside one,
 * the renderer binds each field to its place in that record, evaluates its
 * conditions against the section's own fields, and prefixes its DOM id.
 */
export interface SectionScope {
  /** The section's key in the store: `billing`, or `billing.address` nested. */
  key: string;
  /** Where the section's record sits in the form's values. */
  path: readonly string[];
  /** Resolves a reference written inside the section to a key in it. */
  resolveRef: (ref: string) => string;
  /**
   * The store key and value path of a field a reference inside the section
   * names: one of the section's own, else one of an enclosing scope's.
   */
  locate: (ref: string) => { key: string; path: readonly string[] };
  /** Prepended to DOM ids, so a section embedded twice repeats none. */
  idPrefix: string;
  /** The DOM id of the field a reference inside the section names. */
  domId: (ref: string) => string | undefined;
}

export const SectionScopeContext = shared('context:section', () => createContext<SectionScope | null>(null));

/**
 * The embedded-form section being rendered, or `null` at the form's top
 * level. A custom container that validates its children by key (as the
 * wizard validates a step) needs it to name them as the store does:
 * `${scope.key}.${key}` inside a section.
 */
export function useSectionScope(): SectionScope | null {
  return useContext(SectionScopeContext);
}
