import type React from 'react';
import { useCallback, useEffect, useRef } from 'react';
import type { FormEventHandlers, FormStepInfo } from '../types';
import type { FormSchema } from '../types/schema';
import type { FormStoreInstance } from '../store';

/**
 * What a form tells its host about a respondent's progress: steps moved
 * between, fields entered and left, and unfinished responses. Funnels and
 * drop-off by question are built on these.
 */

/** A focus target inside a popup the form portals (a list, a calendar). */
const POPUP = Symbol('popup');

/** The key of the field `element` is in, `POPUP` inside a form's popup, else undefined. */
function fieldOf(element: Element | null): string | typeof POPUP | undefined {
  if (!element || typeof element.closest !== 'function') return undefined;
  const field = element.closest('[data-kwf-field]');
  if (field) return field.getAttribute('data-kwf-field') || undefined;
  // A popup opens from the field the respondent is in, and portals into the
  // form's root: focus moving into it hasn't left that field.
  return element.closest('[data-kwf-portal]') ? POPUP : undefined;
}

/** Two seconds after the last change or step. */
export const DEFAULT_PARTIAL_DEBOUNCE_MS = 2000;

export interface FormEventsOptions {
  store: FormStoreInstance;
  schema: FormSchema;
  handlers: React.MutableRefObject<FormEventHandlers | undefined>;
  /** Set once the form has been submitted: an unfinished response is no more. */
  submitted: React.MutableRefObject<boolean>;
  partialDebounceMs?: number;
}

export function useFormEvents({ store, schema, handlers, submitted, partialDebounceMs }: FormEventsOptions) {
  const currentStep = useRef<FormStepInfo | null>(null);
  const furthestStep = useRef<FormStepInfo | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const delayRef = useRef(partialDebounceMs);
  delayRef.current = partialDebounceMs;
  const capturing = schema.settings?.partialSubmissions === true;

  /** Report the response so far, if the form keeps unfinished ones. */
  const send = useCallback(() => {
    const onPartial = handlers.current?.onPartial;
    if (!capturing || !onPartial || submitted.current) return;
    onPartial({ values: store.getState().getPartialValues(), currentStep: currentStep.current, furthestStep: furthestStep.current });
  }, [capturing, handlers, store, submitted]);

  /** Report a pending response now: the page is going away. */
  const flush = useCallback(() => {
    if (pending.current === undefined) return;
    clearTimeout(pending.current);
    pending.current = undefined;
    send();
  }, [send]);

  /** Report the response once the respondent pauses. */
  const schedule = useCallback(() => {
    if (!capturing || !handlers.current?.onPartial || submitted.current) return;
    if (pending.current !== undefined) clearTimeout(pending.current);
    pending.current = setTimeout(() => {
      pending.current = undefined;
      send();
    }, delayRef.current ?? DEFAULT_PARTIAL_DEBOUNCE_MS);
  }, [capturing, handlers, send, submitted]);

  // A change the respondent makes — the form is dirty — not one the form
  // makes itself: computing a value or loading a record leaves it clean.
  useEffect(() => {
    if (!capturing) return;
    const unsubscribe = store.subscribe(
      (s) => s.values,
      () => {
        if (store.getState().isDirty) schedule();
      }
    );
    return () => {
      unsubscribe();
      flush();
    };
  }, [capturing, store, schedule, flush]);

  // A respondent who closes the tab mid-pause is the one drop-off is about.
  useEffect(() => {
    if (!capturing || typeof window === 'undefined') return;
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [capturing, flush]);

  /** A respondent moved from one wizard step to another. */
  const reportStepChange = useCallback(
    (from: FormStepInfo, to: FormStepInfo) => {
      currentStep.current = to;
      const furthest = furthestStep.current;
      if (!furthest || furthest.wizard !== to.wizard || to.index > furthest.index) furthestStep.current = to;
      handlers.current?.onStepChange?.(from, to);
      schedule();
    },
    [handlers, schedule]
  );

  // Fields entered and left, caught where focus events bubble to the form's
  // root rather than in each of the components.
  const focusedField = useRef<string | undefined>(undefined);
  const onFocus = useCallback(
    (e: React.FocusEvent) => {
      const key = fieldOf(e.target as Element);
      if (key === POPUP || key === focusedField.current) return;
      focusedField.current = key;
      if (key) handlers.current?.onFieldFocus?.(key);
    },
    [handlers]
  );
  const onBlur = useCallback(
    (e: React.FocusEvent) => {
      const left = focusedField.current;
      if (!left) return;
      const next = fieldOf(e.relatedTarget as Element | null);
      if (next === POPUP || next === left) return;
      focusedField.current = undefined;
      handlers.current?.onFieldBlur?.(left);
    },
    [handlers]
  );

  return { reportStepChange, onFocus, onBlur };
}
