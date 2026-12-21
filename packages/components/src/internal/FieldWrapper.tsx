import { useState, type ReactNode } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { getFieldKey, useFieldA11y, useT, type FieldA11y, type FieldDefinition, usePortalContainer } from '@kraftwizard/forms-core';
import { useAlertRole } from './alertRole';
import { asContent } from './schemaNode';
import { cn } from '../utils';

/**
 * The shell every input field shares: wrapper, label, tooltip, error, helper
 * text, size — and the accessibility wiring, handed to the control through a
 * render prop.
 *
 * Only 6 of 62 components used this; the rest hand-rolled the same markup,
 * and it drifted: nine linked no error to their control, six set no
 * `aria-invalid`, eight ignored the designer's CSS class (reading
 * `props.className` while the designer writes `field.className`), and the
 * designer's Tooltip and Size settings were read by nothing at all. Every
 * input renders through here now, so those behave the same everywhere.
 *
 * Read component options from `field.props`; never expect them as top-level
 * props.
 */

export interface FieldWrapperProps {
  /** The field being rendered */
  field: FieldDefinition;
  /** Current validation error */
  error?: string;
  /** Whether the control is disabled */
  disabled?: boolean;
  /** Whether the control is read-only */
  readOnly?: boolean;
  /** Extra classes for the wrapper, e.g. `kwf-matrix-field` */
  className?: string;
  /**
   * When true the label is rendered as a plain `<span>` with an id rather than
   * a `<label htmlFor>`. Use for composite controls (matrix, checkbox group,
   * signature) where there is no single focusable element to point at; wire the
   * group up with `aria-labelledby={a11y.labelId}`.
   */
  asGroup?: boolean;
  /**
   * The control draws its own label beside it (checkbox, switch). The wrapper
   * then renders no label, only the tooltip, error and helper text.
   */
  inlineLabel?: boolean;
  /** The control itself */
  children: (a11y: FieldA11y & { labelId: string }) => ReactNode;
}

const SIZE_CLASS: Record<string, string> = { sm: 'kwf-size-sm', lg: 'kwf-size-lg' };

export function FieldWrapper({
  field,
  error,
  disabled,
  readOnly,
  className,
  asGroup = false,
  inlineLabel = false,
  children,
}: FieldWrapperProps) {
  const props = field.props ?? {};
  const { label, helperText, required, tooltip, size } = props as {
    label?: ReactNode;
    helperText?: ReactNode;
    required?: boolean;
    tooltip?: string;
    size?: string;
  };

  const a11y = useFieldA11y(field, {
    error,
    helperText: helperText ? String(helperText) : undefined,
    required,
    disabled,
    readOnly,
    tip: tooltip || undefined,
  });
  const labelId = `${a11y.inputId}-label`;
  // Text or a number from a schema, or an element passed in code. An object
  // from JSON (`"label": { "en": … }`) was handed to React as a child, and
  // the field failed to render.
  const shownLabel = asContent(label);
  const errorRole = useAlertRole(error);
  const labelClass = cn('kwf-label', required && 'kwf-label-required');

  return (
    <div
      className={cn(
        'kwf-field',
        size && SIZE_CLASS[size as string],
        className,
        // Both: the designer writes `field.className`; hand-written schemas
        // often put it in props.
        typeof props.className === 'string' && props.className,
        field.className
      )}
      style={field.style}
      // The key the form keeps this field's value under, so focus entering
      // it can be told to the host (`onFieldFocus`) — `lines.0.sku` in a
      // repeater row, as the renderer names it.
      data-kwf-field={getFieldKey(field)}
    >
      {!inlineLabel && (shownLabel || tooltip) ? (
        <div className="kwf-label-row">
          {shownLabel ? (
            asGroup ? (
              <span id={labelId} className={labelClass}>
                {shownLabel}
              </span>
            ) : (
              <label {...a11y.labelProps} id={labelId} className={labelClass}>
                {shownLabel}
              </label>
            )
          ) : null}
          {tooltip ? <InfoTip text={tooltip} /> : null}
        </div>
      ) : null}

      {children({ ...a11y, labelId })}

      {inlineLabel && tooltip ? <InfoTip text={tooltip} /> : null}

      {error ? (
        <p {...a11y.errorProps} role={errorRole} className="kwf-error-message">
          {error}
        </p>
      ) : null}

      {helperText ? (
        <p {...a11y.helperProps} className="kwf-helper-text">
          {helperText}
        </p>
      ) : null}

      {/* The tooltip as the control's description, for screen readers. */}
      {tooltip ? (
        <span id={`${a11y.inputId}-tip`} className="kwf-sr-only">
          {tooltip}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The designer's per-field tooltip: an info button beside the label that
 * shows the text on a click or tap — and on hover with a mouse. As a hover
 * tooltip it never opened on a touch screen.
 */
function InfoTip({ text }: { text: string }) {
  const t = useT();
  const portalContainer = usePortalContainer();
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="kwf-info-tip kwf-design-interactive"
          aria-label={t('ui.moreInfo', 'More information')}
          onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5" />
            <path d="M8 7.2V11M8 5v.01" strokeLinecap="round" />
          </svg>
        </button>
      </Popover.Trigger>
      <Popover.Portal container={portalContainer}>
        <Popover.Content
          className="kwf-tooltip-content"
          sideOffset={4}
          // Announced when opened; focus stays on the button.
          role="status"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {text}
          <Popover.Arrow className="kwf-tooltip-arrow" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export default FieldWrapper;
