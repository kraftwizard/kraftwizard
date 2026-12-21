import { useCallback, useMemo } from 'react';
import { useStore } from 'zustand';
import { useFormStore, useKraftFormContext } from '../context';
import type { FieldDefinition } from '../types/schema';
import { getFieldKey, walkFields } from '../utils/fieldKey';
import { readOwn } from '../utils/valuePath';
import { resolveFieldState } from '../engine/effectiveField';

/** Stable empty values for a field with no conditions to evaluate. */
const NO_VALUES: Record<string, unknown> = {};

/**
 * Field state returned by useField hook
 */
export interface UseFieldReturn<T = unknown> {
  /** Current field value */
  value: T;
  /** Set field value */
  setValue: (value: T) => void;
  /** Current error message */
  error: string | undefined;
  /** Whether field has been touched */
  touched: boolean;
  /** Whether field value has changed */
  dirty: boolean;
  /** Mark field as touched (triggers on blur) */
  onBlur: () => void;
  /**
   * Props to spread on a native `input`, `textarea` or `select`. A boolean
   * value is bound through `checked`, anything else through `value`.
   */
  inputProps: {
    /** What an input takes: `''` for no value, and never a boolean (that is `checked`). */
    value?: Exclude<T, null | undefined | boolean> | '';
    checked?: boolean;
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
    onBlur: () => void;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    id: string;
    name: string;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
  };
  /** Field definition */
  field: FieldDefinition<T>;
  /** Whether form is submitting */
  isSubmitting: boolean;
}

/** A field in the tree by `id`, or else by `name`. */
function findField(fields: FieldDefinition[], ref: string): FieldDefinition | undefined {
  let byId: FieldDefinition | undefined;
  let byName: FieldDefinition | undefined;
  walkFields(fields, (field) => {
    if (!byId && field.id === ref) byId = field;
    if (!byName && field.name === ref) byName = field;
  });
  return byId ?? byName;
}

/** What a native control's change means as a value. */
function readControl(target: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): unknown {
  if (target instanceof HTMLSelectElement && target.multiple) {
    return Array.from(target.selectedOptions, (option) => option.value);
  }
  if (target instanceof HTMLInputElement) {
    if (target.type === 'checkbox') return target.checked;
    if (target.type === 'number' || target.type === 'range') {
      // Cleared, or half-typed ("-"): no number yet, rather than 0.
      return Number.isNaN(target.valueAsNumber) ? null : target.valueAsNumber;
    }
  }
  return target.value;
}

/**
 * A single field's state and handlers, for building a custom field.
 *
 * `fieldRef` is the field's `id` or its `name`. Its value, error and touched
 * state are read and written under the key the form keeps them by — `name`,
 * falling back to `id` — as every other part of the library does. The hook
 * read and wrote `values[id]`, so for any named field the value never
 * arrived, and looking a field up by name threw.
 */
export function useField<T = unknown>(fieldRef: string): UseFieldReturn<T> {
  const store = useFormStore();
  const { schema, registry, resolveRef, domId } = useKraftFormContext();

  const field = useMemo(
    () => findField(schema.fields, fieldRef) as FieldDefinition<T> | undefined,
    [schema.fields, fieldRef]
  );

  if (!field) {
    throw new Error(`Field "${fieldRef}" not found in schema`);
  }

  const key = getFieldKey(field);

  // Subscribe to specific field state
  const value = useStore(store, (s) => s.values[key] as T);
  const error = useStore(store, (s) => readOwn(s.errors, key));
  const touched = useStore(store, (s) => Boolean(readOwn(s.touched, key)));
  const dirty = useStore(store, (s) => Boolean(s.dirty[key]));
  const isSubmitting = useStore(store, (s) => s.isSubmitting);
  const setValue = useStore(store, (s) => s.setValue);
  const setTouched = useStore(store, (s) => s.setTouched);

  // Required, disabled and read-only as the field's conditions leave them —
  // what the form validates — not only its static props.
  const conditional = Boolean(field.conditions?.length);
  // Hidden fields read as empty, as the store reads them.
  const values = useStore(store, (s) => (conditional ? s.conditionValues() : NO_VALUES));
  const state = useMemo(
    () => resolveFieldState(field, values, resolveRef, registry.get(field.type)),
    [field, values, resolveRef, registry]
  );

  const handleSetValue = useCallback((newValue: T) => setValue(key, newValue), [key, setValue]);

  const handleBlur = useCallback(() => setTouched(key, true), [key, setTouched]);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setValue(key, readControl(e.target)),
    [key, setValue]
  );

  // The form's DOM id, as the renderer gives its own fields: the bare field
  // id was the same in two forms on one page, and a label could name the
  // other form's input.
  const id = domId(field.id) ?? field.id;
  const inputProps: UseFieldReturn<T>['inputProps'] = {
    ...(typeof value === 'boolean'
      ? { checked: value }
      : // `''` rather than `undefined`, so the input stays controlled.
        { value: (value ?? '') as Exclude<T, null | undefined | boolean> | '' }),
    onChange: handleInputChange,
    onBlur: handleBlur,
    disabled: state.disabled || undefined,
    readOnly: Boolean(state.props.readOnly) || undefined,
    required: Boolean(state.props.required) || undefined,
    id,
    name: key,
    'aria-invalid': !!error,
    'aria-describedby': error ? `${id}-error` : undefined,
  };

  return {
    value,
    setValue: handleSetValue,
    error,
    touched,
    dirty,
    onBlur: handleBlur,
    inputProps,
    field,
    isSubmitting,
  };
}
