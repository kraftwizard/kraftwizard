import { useMemo } from 'react';
import type { FieldDefinition } from '../types/schema';
import { useKraftFormContext, useFormState } from '../context/KraftFormContext';
import { evaluateFieldConditions, type ConditionResult } from '../engine/conditionalEngine';
import { useSectionScope } from '../renderer/SectionScope';
import { overlaySections } from '../utils/valuePath';

/** Stable empty values for children without conditions. */
const NO_VALUES: Record<string, unknown> = {};

/**
 * How each of a container's children stands under its conditions right now:
 * whether it is visible, whether it is disabled, and the props a rule sets.
 *
 * A container that lists its children itself — a wizard's step indicator, a
 * tab strip — needs this before it renders them. Visibility used to be
 * decided only inside each child's own renderer, which returns nothing for a
 * hidden child, so the wizard still listed a hidden "Business" step and Next
 * landed on a blank page; a step's label set by a rule was ignored too.
 *
 * Evaluated exactly as the renderer evaluates each child, inside an embedded
 * form's section included.
 */
export function useChildConditions(
  children: readonly FieldDefinition[] | undefined
): ConditionResult[] {
  const { resolveRef: formResolveRef } = useKraftFormContext();
  const scope = useSectionScope();
  const resolveRef = scope ? scope.resolveRef : formResolveRef;

  // Values are only needed when some child has conditions; subscribing
  // regardless would re-render the container on every keystroke.
  const hasConditions = Boolean(children?.some((child) => child.conditions?.length));
  // Hidden fields read as empty, as the store reads them.
  const formValues = useFormState((s) => (hasConditions ? s.conditionValues() : NO_VALUES));

  return useMemo(() => {
    const values = scope ? overlaySections(formValues, scope.path) : formValues;
    return (children ?? []).map((child) =>
      evaluateFieldConditions(child.conditions, values, resolveRef)
    );
  }, [children, formValues, scope, resolveRef]);
}
