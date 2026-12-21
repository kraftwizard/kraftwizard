import { useFormStore, useKraftFormContext } from '../context';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import type { FormState, FormActions } from '../types';

/**
 * Hook to access form state and actions
 * Provides the full form store API
 *
 * The selectors are wrapped in `useShallow` because they build a fresh object
 * literal on every call. Without it zustand sees a new reference on every
 * store notification and re-renders the consumer on any change, however
 * unrelated.
 */
export function useKraftForm() {
  const store = useFormStore();

  const state = useStore(
    store,
    useShallow((s) => ({
      values: s.values,
      errors: s.errors,
      touched: s.touched,
      dirty: s.dirty,
      isSubmitting: s.isSubmitting,
      isValidating: s.isValidating,
      isValid: s.isValid,
      isDirty: s.isDirty,
      submitCount: s.submitCount,
    }))
  );

  const actions = useStore(
    store,
    useShallow((s) => ({
      setValue: s.setValue,
      setValues: s.setValues,
      setError: s.setError,
      setErrors: s.setErrors,
      setTouched: s.setTouched,
      reset: s.reset,
      clearErrors: s.clearErrors,
      validateField: s.validateField,
      validateForm: s.validateForm,
      submit: s.submit,
    }))
  );

  return {
    ...state,
    ...actions,
  } as FormState & FormActions;
}

/**
 * Hook to get a specific form value.
 *
 * Accepts either a field `name` or its `id`.
 */
export function useFormValue<T = unknown>(fieldRef: string): T {
  const store = useFormStore();
  const { resolveRef } = useKraftFormContext();
  return useStore(store, (s) => s.values[resolveRef(fieldRef)] as T);
}

/**
 * Hook to get all form values
 */
export function useFormValues(): Record<string, unknown> {
  const store = useFormStore();
  return useStore(store, (s) => s.values);
}

/**
 * Hook to check if form is valid
 */
export function useFormValid(): boolean {
  const store = useFormStore();
  return useStore(store, (s) => s.isValid);
}

/**
 * Hook to check if form is dirty
 */
export function useFormDirty(): boolean {
  const store = useFormStore();
  return useStore(store, (s) => s.isDirty);
}

/**
 * Hook to check if form is submitting
 */
export function useFormSubmitting(): boolean {
  const store = useFormStore();
  return useStore(store, (s) => s.isSubmitting);
}

