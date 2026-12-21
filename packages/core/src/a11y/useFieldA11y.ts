import { useId } from 'react';
import { useRenderMode } from '../renderer/RenderModeContext';
import type { FieldDefinition } from '../types/schema';

/**
 * Derives the accessibility wiring for a field.
 *
 * Every input-bearing component needs the same set of relationships — a label
 * bound by `htmlFor`, an error node referenced by `aria-errormessage`, helper
 * text referenced by `aria-describedby`, and `aria-invalid`/`aria-required`
 * flags. Hand-rolling that per component is why 37 of 63 components shipped
 * with no ARIA at all. This derives it once.
 *
 * Lives in core rather than the component package so alternative component
 * libraries (a future MUI or shadcn adapter) get the same semantics for free.
 */

export interface FieldA11yOptions {
  /** Current validation error, if any */
  error?: string;
  /** Helper text rendered below the control */
  helperText?: string;
  /** Whether the field is required */
  required?: boolean;
  /** Whether the field is disabled */
  disabled?: boolean;
  /** Whether the field is read-only */
  readOnly?: boolean;
  /** The designer's tooltip text, read as part of the control's description */
  tip?: string;
}

export interface FieldA11y {
  /** Element id for the control */
  inputId: string;
  /** Element id for the error node */
  errorId: string;
  /** Element id for the helper-text node */
  helperId: string;
  /** Spread onto the `<label>` */
  labelProps: {
    htmlFor: string;
  };
  /** Spread onto the control */
  inputProps: {
    id: string;
    name: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    'aria-invalid'?: true;
    'aria-required'?: true;
    'aria-errormessage'?: string;
    'aria-describedby'?: string;
  };
  /** Spread onto the error node */
  errorProps: {
    id: string;
    role: 'alert';
  };
  /** Spread onto the helper-text node */
  helperProps: {
    id: string;
  };
}

/**
 * For controls that are not a single focusable element — a matrix grid, a
 * checkbox group, a signature canvas — spread these onto the group wrapper
 * instead of `inputProps`, and label it with `aria-labelledby`.
 */
export interface FieldGroupA11y {
  role: 'group';
  'aria-labelledby'?: string;
  'aria-invalid'?: true;
  'aria-required'?: true;
  'aria-errormessage'?: string;
  'aria-describedby'?: string;
}

export function useFieldA11y(
  field: Pick<FieldDefinition, 'id' | 'name'>,
  options: FieldA11yOptions = {}
): FieldA11y {
  const generatedId = useId();
  const { error, helperText, required, disabled, readOnly, tip } = options;

  // The designer draws the canvas and the preview at the same time, both
  // from the same fields. Equal ids pointed the preview's labels at the
  // canvas's inputs (and are invalid HTML). The canvas gets its own prefix;
  // a published form keeps `id` = field id, which actions rely on.
  const { mode } = useRenderMode();
  const inputId = field.id ? (mode === 'design' ? `kwf-design-${field.id}` : field.id) : generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;
  const tipId = `${inputId}-tip`;

  // The error is referenced from both `aria-errormessage` (the spec's
  // mechanism) and `aria-describedby` — support for aria-errormessage is still
  // patchy, and describedby is announced by every screen reader. The helper
  // text stays with an error — it was hidden exactly when its format or
  // password rules were needed — and the tooltip is read too: on touch, or
  // to a screen reader, it was out of reach.
  const describedBy =
    [error && errorId, helperText && helperId, tip && tipId].filter(Boolean).join(' ') || undefined;

  return {
    inputId,
    errorId,
    helperId,
    labelProps: { htmlFor: inputId },
    inputProps: {
      id: inputId,
      // The submitted payload is keyed by `name`, falling back to the
      // generated `id` only when no name was assigned.
      name: field.name ?? field.id,
      required: required || undefined,
      disabled: disabled || undefined,
      readOnly: readOnly || undefined,
      // Emit these only when true — `aria-invalid="false"` is noise.
      'aria-invalid': error ? true : undefined,
      'aria-required': required ? true : undefined,
      'aria-errormessage': error ? errorId : undefined,
      'aria-describedby': describedBy,
    },
    errorProps: { id: errorId, role: 'alert' },
    helperProps: { id: helperId },
  };
}

/**
 * Group-level ARIA for composite controls. Pass the id of the element that
 * labels the group (usually `${inputId}-label`).
 */
export function getFieldGroupA11y(
  a11y: FieldA11y,
  options: FieldA11yOptions & { labelledBy?: string } = {}
): FieldGroupA11y {
  const { error, helperText, required, labelledBy } = options;
  return {
    role: 'group',
    'aria-labelledby': labelledBy,
    'aria-invalid': error ? true : undefined,
    'aria-required': required ? true : undefined,
    'aria-errormessage': error ? a11y.errorId : undefined,
    'aria-describedby': helperText ? a11y.helperId : undefined,
  };
}
