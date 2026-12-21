import { useRef } from 'react';
import { useFormState } from '@kraftwizard/forms-core';

/**
 * `'alert'` for an error to announce, or `undefined` for one a submit
 * produced.
 *
 * After a failed submit the form announces how many fields need attention;
 * with every field's error an alert as well, a submit read out a burst of
 * them. An error the user meets on one field — on leaving it — is still an
 * alert, and so is any error after the submit's one has cleared.
 */
export function useAlertRole(error: string | undefined): 'alert' | undefined {
  const isSubmitting = useFormState((s) => s.isSubmitting);
  const fromSubmit = useRef<string | undefined>(undefined);
  if (isSubmitting) fromSubmit.current = error;
  else if (!error) fromSubmit.current = undefined;
  return error && error === fromSubmit.current ? undefined : 'alert';
}
