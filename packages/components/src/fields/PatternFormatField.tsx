import React, { useMemo, useRef } from 'react';
import { useIsomorphicLayoutEffect } from '../internal/useIsomorphicLayoutEffect';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { FieldWrapper } from '../internal/FieldWrapper';
import { applyEdit, createPatternMask, formatPattern, toRaw } from '../internal/patternMask';
import { cn } from '../utils';

// The caret is placed after React has written the new text; on the server
// there is no caret, and React warns about layout effects.

/**
 * PatternFormatField - Input with pattern-based formatting.
 *
 * Examples: phone numbers, SSNs, credit cards, dates. The *raw* value — only
 * the characters typed into the pattern's slots — is what reaches the form
 * store; the mask is presentation only.
 *
 * - Edits are read against the text the field showed (see `applyEdit`), so a
 *   mask's literal digits are never mistaken for input: `+1 (###) ###-####`
 *   with 5551234567 typed stores 5551234567. It used to store 1111111115.
 * - Slots take digits, with the numeric keyboard on phones, unless
 *   `accept: 'alphanumeric'`. They used to take letters in a phone mask.
 * - A partly filled value is invalid (the type's implied rule), so a
 *   half-typed number no longer passes `required`.
 * - The caret stays where the user was typing instead of jumping to the end.
 * - The text is derived from the value during render, so a server-rendered
 *   edit form shows it rather than a blank input.
 *
 * Options come from `field.props` (see `PatternFormatProps` in @kraftwizard/forms-core).
 */
export function PatternFormatField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<string, 'patternFormat'>) {
  const {
    placeholder,
    format = '(###) ###-####',
    mask: maskChar = '_',
    allowEmptyFormatting = false,
    patternChar = '#',
    accept = 'digits',
  } = field.props ?? {};

  const mask = useMemo(
    () => createPatternMask({ format, patternChar, mask: maskChar, accept }),
    [format, patternChar, maskChar, accept]
  );
  const raw = toRaw(mask, value);
  const displayValue = formatPattern(mask, raw, Boolean(allowEmptyFormatting));

  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const deleteDirection = useRef<'backward' | 'forward'>('backward');

  // Put the caret where the edit left it, once React has written the text.
  useIsomorphicLayoutEffect(() => {
    const input = inputRef.current;
    const caret = pendingCaret.current;
    if (!input || caret === null) return;
    pendingCaret.current = null;
    if (document.activeElement !== input) return;
    const at = Math.min(caret, input.value.length);
    input.setSelectionRange(at, at);
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const inputType = (e.nativeEvent as InputEvent | undefined)?.inputType;
    const direction =
      inputType === 'deleteContentForward'
        ? 'forward'
        : inputType === 'deleteContentBackward'
          ? 'backward'
          : deleteDirection.current;
    deleteDirection.current = 'backward';

    const next = applyEdit(mask, raw, displayValue, input.value, direction);
    pendingCaret.current = next.caret;
    if (next.raw === raw) {
      // Nothing the value can hold (a letter in a digits pattern): React puts
      // the old text back, and the caret goes back where it was.
      const at = Math.min(next.caret, displayValue.length);
      requestAnimationFrame(() => {
        if (document.activeElement === input) input.setSelectionRange(at, at);
      });
      return;
    }
    // The store holds the raw value; the mask is display-only.
    onChange(next.raw);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Which way a deletion went, for browsers whose change event does not say.
    if (e.key === 'Delete') deleteDirection.current = 'forward';
    else if (e.key === 'Backspace') deleteDirection.current = 'backward';
  };

  const handleBlur = () => {
    // Previously omitted, so the field was never marked touched and its
    // validation errors stayed hidden.
    onBlur?.();
  };

  return (
    <FieldWrapper
      field={field}
      error={error}
      disabled={disabled}
      readOnly={readOnly}
      className="kwf-pattern-format-field"
    >
      {(a11y) => (
        <input
          {...a11y.inputProps}
          ref={inputRef}
          type="text"
          inputMode={accept === 'alphanumeric' ? 'text' : 'numeric'}
          value={displayValue}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          placeholder={placeholder ?? format.split(patternChar).join(mask.emptyChar)}
          className={cn('kwf-input', error && 'kwf-input-error')}
        />
      )}
    </FieldWrapper>
  );
}

export default PatternFormatField;
