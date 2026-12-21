/**
 * KraftWizard Core Types
 * Re-export all types from schema
 */

export * from './schema';

// Imported for local use below; also re-exported by the star export above.
import type { FieldComponentProps } from './schema';

/**
 * Form state types
 */
export interface FormState {
  /** Current form values keyed by field ID */
  values: Record<string, unknown>;
  /**
   * Validation errors keyed by field ID. A field inside a repeater item is
   * keyed by its item path, `lines.0.sku` (see `itemFieldPath`).
   */
  errors: Record<string, string | undefined>;
  /** Touched fields (user has interacted), keyed as `errors` is. */
  touched: Record<string, boolean>;
  /** Dirty fields (value changed from default) */
  dirty: Record<string, boolean>;
  /** Form-level flags */
  isSubmitting: boolean;
  isValidating: boolean;
  isValid: boolean;
  isDirty: boolean;
  submitCount: number;
  /**
   * What the last `onSubmit` threw, as a message, until the next submit
   * starts. Also reported to `onError` as `{ _form }`.
   */
  submitError?: string;
}

/**
 * Form store actions
 */
export interface FormActions {
  /** Set a field value */
  setValue: (fieldId: string, value: unknown) => void;
  /** Set multiple values at once */
  setValues: (values: Record<string, unknown>) => void;
  /** Set a field error */
  setError: (fieldId: string, error: string | undefined) => void;
  /** Set multiple errors at once */
  setErrors: (errors: Record<string, string | undefined>) => void;
  /** Mark field as touched */
  setTouched: (fieldId: string, touched?: boolean) => void;
  /**
   * Reset the form to its initial values — or to `values`, which then become
   * the initial values a later `reset()` returns to (a record loaded after
   * the form was shown, say).
   */
  reset: (values?: Record<string, unknown>) => void;
  /**
   * The values as an unfinished response would keep them: what a submit
   * would send (hidden fields left out unless `settings.submitHiddenFields`),
   * without any field marked `sensitive` or of a sensitive type.
   */
  getPartialValues: () => Record<string, unknown>;
  /**
   * The values as conditions and computed fields read them: a hidden field,
   * and one hidden because of it, reads as empty. The same object for the
   * same values, so it can be selected.
   */
  conditionValues: () => Record<string, unknown>;
  /**
   * How many errors are on fields on screen, a repeater item's included:
   * what "fields need attention" counts. An error on a hidden field, or on
   * a key no field holds, is not one of them.
   */
  visibleErrorCount: () => number;
  /** Clear all errors */
  clearErrors: () => void;
  /** Validate a single field */
  validateField: (fieldId: string) => Promise<boolean>;
  /** Validate all fields */
  validateForm: () => Promise<boolean>;
  /**
   * Validate and submit. While a submit is running, another call joins it
   * rather than calling `onSubmit` again. Rejects with whatever `onSubmit`
   * threw, after reporting it to `onError`.
   */
  submit: () => Promise<void>;
  /**
   * Carry item-level errors and touched state along when a repeater's items
   * are reordered or removed, so an error stays with the item it describes.
   * `order[newIndex]` is the item's previous index, or `-1` for a new item.
   */
  remapItems: (containerKey: string, order: number[]) => void;
  /**
   * Hand the store the fields of an embedded form that arrived after the
   * store was built (one fetched from `formUrl`), so they are seeded,
   * validated and submitted like the rest. They live under the embed's key:
   * `{ billing: { street } }`, validated as `billing.street`. Calling it
   * again replaces the section's fields; values already entered are kept.
   * Ignored for a field that holds no section.
   */
  registerSection: (containerKey: string, fields: import('./schema').FieldDefinition[]) => void;
}

/**
 * Combined form store type
 */
export type FormStore = FormState & FormActions;

// NOTE: `FieldComponentProps` used to be declared here as well as in
// `./schema`. A local declaration shadows a star re-export, so this one won
// — and it lacked `children`, which every layout component destructures.
// The canonical definition now lives in `./schema` and reaches consumers
// through the `export * from './schema'` above.

/**
 * Component registry entry
 */
export interface ComponentRegistryEntry {
  /** React component */
  component: React.ComponentType<FieldComponentProps<unknown>>;
  /** Default props for this component type */
  defaultProps?: Record<string, unknown>;
}

/**
 * A custom validator, as `registerValidator` takes it: given the value, its
 * rule and all of the form's values, it returns the message to show, or
 * `undefined` when the value is valid.
 */
export type ValidatorFunction = (
  value: unknown,
  rule: import('./schema').ValidationRule,
  values: Record<string, unknown>
) => string | undefined | Promise<string | undefined>;

/**
 * Event handlers for form events
 */
export interface FormEventHandlers {
  /** Called when form values change */
  onChange?: (values: Record<string, unknown>) => void;
  /**
   * Called when the form is submitted and valid. The form waits for a
   * returned promise (one submit at a time); what it resolves to is ignored,
   * so `(values) => fetch(url, …)` works as written.
   */
  onSubmit?: (values: Record<string, unknown>) => void | Promise<unknown>;
  /** Called when validation fails */
  onError?: (errors: Record<string, string>) => void;
  /**
   * Called when a field — or, with no `field`, the whole form — throws while
   * rendering. The field is replaced by a short notice and the rest of the
   * form keeps working; report the error to your error tracker here.
   */
  onRenderError?: (error: unknown, field?: import('./schema').FieldDefinition) => void;
  /**
   * A respondent moved between a wizard's steps: Next, Previous, a step's
   * tab, or the jump to the step holding an error after a failed submit.
   * Not on load, and not when code sets the wizard's value.
   */
  onStepChange?: (from: FormStepInfo, to: FormStepInfo) => void;
  /**
   * Focus entered a field, by the key its value is kept under (`email`,
   * `billing.street`, `lines.0.sku`). Moving within one field — between a
   * group's options, into its list or calendar — isn't reported again.
   */
  onFieldFocus?: (key: string) => void;
  /** Focus left a field it had entered, for another field or out of the form. */
  onFieldBlur?: (key: string) => void;
  /**
   * An unfinished response, for keeping (FORM-31). Called only on a form
   * whose `settings.partialSubmissions` is on, a short while after the
   * respondent last changed a value or moved a step — and at once when the
   * page is hidden or the form goes away — until the form is submitted.
   * Sensitive fields are never in it. Let respondents know their answers are
   * kept as they go.
   */
  onPartial?: (partial: PartialSubmission) => void;
}

/** A wizard step, as `onStepChange` and `onPartial` report it. */
export interface FormStepInfo {
  /** The wizard's key: its `name`, or its `id`. */
  wizard: string;
  /** The step's position among all the wizard's steps, from 0. */
  index: number;
  /** The step field's `id`. */
  id: string;
  /** The step's caption as shown. */
  label: string;
}

/** What `onPartial` reports. */
export interface PartialSubmission {
  /** The values so far, as `getPartialValues` gives them. */
  values: Record<string, unknown>;
  /** The step the respondent is on; `null` on a form with no wizard, or before the first move. */
  currentStep: FormStepInfo | null;
  /** The furthest step they reached. */
  furthestStep: FormStepInfo | null;
}

