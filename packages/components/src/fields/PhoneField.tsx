import React, { forwardRef, useRef } from 'react';
import { useIsomorphicLayoutEffect } from '../internal/useIsomorphicLayoutEffect';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/** National-number grouping for common calling codes. */
const GROUPS: Record<string, number[]> = {
  '+1': [3, 3, 4], // (555) 123-4567
  '+91': [5, 5], // 98765 43210
  '+44': [4, 6], // 7911 123456
  '+61': [3, 3, 3],
  '+971': [2, 3, 4],
  '+65': [4, 4],
};

const normalizeCode = (code: unknown) => {
  const digits = String(code ?? '+1').replace(/\D/g, '');
  return digits ? `+${digits}` : '+1';
};

/** Calling codes whose national numbers keep their leading 0 in E.164. */
const KEEPS_LEADING_ZERO = new Set(['+39', '+378', '+379']);

/** National digits at most, per calling code: ten across North America. */
const maxNationalDigits = (countryCode: string) => (countryCode === '+1' ? 10 : 15 - (countryCode.length - 1));

/**
 * The national digits a stored value or typed text holds for this calling
 * code, or `null` when it is a number for another country.
 *
 * Typed nationally, a number starts with its trunk prefix — "07911 123456"
 * in the UK — which E.164 leaves out: it was kept, storing +4407911123456,
 * which SMS and voice providers reject. A number written with a different
 * calling code ("+44…" in a +1 field) is not this field's number at all; it
 * was read as national digits and stored as +1447….
 */
export function nationalDigits(value: unknown, countryCode: string): string | null {
  if (typeof value !== 'string' || !value) return '';
  const trimmed = value.trim();
  let digits = trimmed.replace(/\D/g, '');
  const codeDigits = countryCode.slice(1);
  if (trimmed.startsWith('+')) {
    if (!digits.startsWith(codeDigits)) return codeDigits.startsWith(digits) ? '' : null;
    digits = digits.slice(codeDigits.length);
  }
  if (countryCode !== '+1' && !KEEPS_LEADING_ZERO.has(countryCode)) digits = digits.replace(/^0/, '');
  return digits.slice(0, maxNationalDigits(countryCode));
}

/** Format national digits for display: grouped per country, else by 3s/4s. */
export function formatNational(digits: string, countryCode: string): string {
  if (!digits) return '';
  const groups = GROUPS[countryCode];
  if (countryCode === '+1' && digits.length <= 10) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  const out: string[] = [];
  let i = 0;
  for (const size of groups ?? []) {
    if (i >= digits.length) break;
    out.push(digits.slice(i, i + size));
    i += size;
  }
  while (i < digits.length) {
    out.push(digits.slice(i, i + 4));
    i += 4;
  }
  return out.join(' ');
}

/**
 * PhoneField — a phone number with its country calling code.
 *
 * The value is E.164, `+919876543210`: one unambiguous string a backend or an
 * SMS provider accepts as-is. It used to store the US display format
 * "(555) 123-4567" with no calling code at all (the "+1" shown in front was
 * decoration), cut every number to ten digits, and applied US grouping to
 * every country.
 */
export const PhoneField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<string>>(
  function PhoneField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { placeholder, countryCode: rawCode = '+1' } = field.props || {};
    const countryCode = normalizeCode(rawCode);

    const digits = nationalDigits(value, countryCode) ?? '';
    const shown = formatNational(digits, countryCode);

    const inputRef = useRef<HTMLInputElement | null>(null);
    const setRefs = (el: HTMLInputElement | null) => {
      inputRef.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    };

    // Reformatting moved the caret to the end on every keystroke, so a digit
    // typed mid-number sent the next one to the end. The caret goes back
    // after the same number of digits.
    const caretDigits = useRef<number | null>(null);
    useIsomorphicLayoutEffect(() => {
      const input = inputRef.current;
      const count = caretDigits.current;
      if (!input || count === null) return;
      caretDigits.current = null;
      let position = 0;
      for (let seen = 0; position < shown.length && seen < count; position++) {
        if (/\d/.test(shown[position])) seen++;
      }
      input.setSelectionRange(position, position);
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const typed = e.target.value;
      const next = nationalDigits(typed, countryCode);
      if (next === null) return;
      // The text before the caret, read the same way, says how many digits
      // the caret follows.
      const before = nationalDigits(typed.slice(0, e.target.selectionStart ?? typed.length), countryCode) ?? '';
      caretDigits.current = Math.min(before.length, next.length);
      onChange(next ? `${countryCode}${next}` : '');
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <div className="flex">
            <span className="kwf-input-adornment rounded-s-kwf border-e-0" aria-hidden="true">
              {countryCode}
            </span>
            <input
              ref={setRefs}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              {...a11y.inputProps}
              value={shown}
              onChange={handleChange}
              onBlur={onBlur}
              placeholder={placeholder}
              className={cn('kwf-input rounded-s-none', error && 'kwf-input-error')}
            />
          </div>
        )}
      </FieldWrapper>
    );
  }
);

export default PhoneField;
