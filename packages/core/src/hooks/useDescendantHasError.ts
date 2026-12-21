import { useEffect, useMemo, useRef } from 'react';
import type { FieldDefinition } from '../types/schema';
import { useKraftFormContext } from '../context/KraftFormContext';
import { useFormState } from '../context/KraftFormContext';
import { getFieldKey, walkValueFields } from '../utils/fieldKey';
import { useSectionScope } from '../renderer/SectionScope';

/**
 * Whether any field inside `container` currently shows an error, and the
 * submit count, so a container can reveal itself after a failed submit.
 *
 * Without this, a required field inside a collapsed panel, an inactive tab
 * or a closed modal blocked submission while showing nothing: its error
 * rendered nowhere the user could see, and nothing moved focus to it.
 */
export function useDescendantHasError(container: FieldDefinition | undefined): {
  hasError: boolean;
  submitCount: number;
  /** Child index whose subtree holds the first error, or -1. */
  firstErrorChild: number;
  /** Per direct child: whether its subtree holds an error. */
  childHasError: boolean[];
} {
  const { registry } = useKraftFormContext();
  const children = container?.children;
  // Inside an embedded form the store keys its fields by the section's key.
  const prefix = useSectionScope()?.key;

  // Value keys under each direct child, including item paths under repeaters.
  const keysByChild = useMemo(
    () =>
      (children ?? []).map((child) => {
        const keys: string[] = [];
        walkValueFields([child], registry, (f) =>
          keys.push(prefix ? `${prefix}.${getFieldKey(f)}` : getFieldKey(f))
        );
        return keys;
      }),
    [children, registry, prefix]
  );

  const errors = useFormState((s) => s.errors);
  const submitCount = useFormState((s) => s.submitCount);

  const active = Object.entries(errors).filter(([, message]) => Boolean(message));
  const childHasError = keysByChild.map((keys) =>
    active.some(([path]) => keys.some((key) => path === key || path.startsWith(`${key}.`)))
  );
  const firstErrorChild = childHasError.indexOf(true);
  return { hasError: firstErrorChild >= 0, submitCount, firstErrorChild, childHasError };
}

/**
 * Run `reveal` once per failed submit when a field inside `container` has
 * an error — for a container to open, switch tab or change step.
 *
 * Keyed on the submit *finishing*: `submitCount` rises when a submit starts,
 * before validation has set any errors, so reacting to it alone saw no
 * error and never revealed anything.
 */
export function useRevealOnFailedSubmit(
  container: FieldDefinition | undefined,
  reveal: (firstErrorChild: number) => void
): { childHasError: boolean[]; hasError: boolean } {
  const { hasError, submitCount, firstErrorChild, childHasError } = useDescendantHasError(container);
  const isSubmitting = useFormState((s) => s.isSubmitting);
  // From 0, not the count at mount: a container drawn after the submit — a
  // collapsed panel inside the tab the submit switched to — reveals its
  // error too. Started at the current count, it never did.
  const handled = useRef(0);
  const revealRef = useRef(reveal);
  revealRef.current = reveal;

  useEffect(() => {
    if (isSubmitting || submitCount === handled.current) return;
    handled.current = submitCount;
    if (firstErrorChild >= 0) revealRef.current(firstErrorChild);
  }, [submitCount, isSubmitting, firstErrorChild]);

  return { childHasError, hasError };
}
