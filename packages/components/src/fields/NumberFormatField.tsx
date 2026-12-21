import React, { forwardRef, useState, useCallback, useMemo } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useLocale } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { numericKeyboard } from '../internal/numericKeyboard';

/** The decimal and grouping characters `locale` uses. */
function separatorsFor(locale: string): { decimal: string; group: string } {
  try {
    const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
    return {
      decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.',
      group: parts.find((p) => p.type === 'group')?.value ?? ',',
    };
  } catch {
    return { decimal: '.', group: ',' };
  }
}

/**
 * Parse what the user typed, in the field's locale.
 *
 * This used to delete every comma and read the rest with `parseFloat`, so a
 * German "1.234,56" became 1.23456. The locale's own decimal separator is
 * now the only one honoured; grouping characters (including the narrow
 * no-break spaces French uses) are ignored.
 */
export function parseLocaleNumber(input: string, locale: string): number | null {
  const { decimal } = separatorsFor(locale);
  let cleaned = '';
  for (const ch of input) {
    if (/[0-9]/.test(ch)) cleaned += ch;
    else if (ch === decimal && !cleaned.includes('.')) cleaned += '.';
    else if ((ch === '-' || ch === '−') && cleaned === '') cleaned = '-';
  }
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * `num` to `digits` decimal places, half away from zero as `Intl` rounds for
 * display. Shifted through the decimal string, so 1.005 rounds to 1.01
 * rather than down from the binary 1.00499….
 */
export function roundTo(num: number, digits: number): number {
  if (!Number.isFinite(num)) return num;
  const abs = Math.abs(num);
  let shifted = Number(`${abs}e${digits}`);
  if (!Number.isFinite(shifted)) shifted = abs * 10 ** digits;
  let rounded = Number(`${Math.round(shifted)}e-${digits}`);
  if (!Number.isFinite(rounded)) rounded = Math.round(shifted) / 10 ** digits;
  return Math.sign(num) * rounded || 0;
}

/** Fraction digits Intl accepts in every engine. */
const MAX_FRACTION_DIGITS = 20;

const CURRENCY_DISPLAYS = new Set(['symbol', 'narrowSymbol', 'code', 'name']);

/**
 * A formatter for the field's settings that never throws.
 *
 * `Intl.NumberFormat` throws a RangeError for a currency code that is not
 * three letters ("I", "IN", "US$", "$") and for fraction digits out of range,
 * and the old fallback retried with the same options, so it threw again. The
 * designer's currency box commits every keystroke: typing "INR" rendered "I"
 * first and the whole builder unmounted, and a saved "$" took the published
 * form down. Settings are now checked first; an unusable currency shows the
 * number as a plain decimal until the code is complete.
 */
export function createNumberFormatter(
  locale: string,
  settings: {
    format?: unknown;
    currency?: unknown;
    currencyDisplay?: unknown;
    decimalPlaces?: unknown;
    thousandSeparator?: unknown;
  }
): Intl.NumberFormat {
  const { format, currency, currencyDisplay, thousandSeparator } = settings;
  const places = Number(settings.decimalPlaces);
  // Set on the field: a currency keeps its own digits otherwise (none for yen).
  const explicit = settings.decimalPlaces !== undefined && settings.decimalPlaces !== null && Number.isFinite(places);
  const decimalPlaces = Number.isFinite(places)
    ? Math.min(Math.max(Math.trunc(places), 0), MAX_FRACTION_DIGITS)
    : 2;
  const plain: Intl.NumberFormatOptions = {
    useGrouping: Boolean(thousandSeparator),
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  };

  let options = plain;
  if (format === 'currency') {
    if (typeof currency === 'string' && /^[A-Za-z]{3}$/.test(currency)) {
      options = {
        useGrouping: Boolean(thousandSeparator),
        style: 'currency',
        currency,
        currencyDisplay: CURRENCY_DISPLAYS.has(currencyDisplay as string)
          ? (currencyDisplay as Intl.NumberFormatOptions['currencyDisplay'])
          : 'symbol',
        // `decimalPlaces` was ignored for currencies.
        ...(explicit ? { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces } : {}),
      };
    }
  } else if (format === 'percentage') {
    options = {
      useGrouping: Boolean(thousandSeparator),
      style: 'percent',
      minimumFractionDigits: 0,
      maximumFractionDigits: decimalPlaces,
    };
  } else if (format === 'integer') {
    options = { useGrouping: Boolean(thousandSeparator), maximumFractionDigits: 0 };
  }

  // A locale the engine does not know falls back to English; options that
  // still fail fall back to a plain decimal.
  for (const [tag, opts] of [
    [locale, options],
    ['en-US', options],
    ['en-US', plain],
  ] as const) {
    try {
      return new Intl.NumberFormat(tag, opts);
    } catch {
      // Try the next, safer combination.
    }
  }
  return new Intl.NumberFormat('en-US');
}

/**
 * NumberFormatField — a number shown formatted (currency, percentage,
 * grouped decimal) and edited as plain digits.
 *
 * Percentages are stored as fractions (12.5% → 0.125) and always edited as a
 * whole percent. Editing used to show "12.5" and then read "15" back as 15 —
 * 1500% — unless the user happened to type the % sign.
 */
export const NumberFormatField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<number | null, 'numberFormat'>>(
  function NumberFormatField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const formLocale = useLocale();
    const {
      placeholder,
      format = 'decimal',
      currency = 'USD',
      currencyDisplay = 'symbol',
      locale: localeProp,
      decimalPlaces = 2,
      prefix = '',
      suffix = '',
      thousandSeparator = true,
    } = field.props || {};
    // The field's own locale wins; otherwise the form's.
    const locale = (localeProp as string | undefined) || formLocale || 'en-US';
    const isPercent = format === 'percentage';

    const formatter = useMemo(
      () =>
        createNumberFormatter(locale, {
          format,
          currency,
          currencyDisplay,
          decimalPlaces: format === 'currency' ? field.props?.decimalPlaces : decimalPlaces,
          thousandSeparator,
        }),
      [format, currency, currencyDisplay, locale, decimalPlaces, thousandSeparator, field.props?.decimalPlaces]
    );

    const formatNumber = useCallback(
      (num: number) => {
        const text = formatter.format(num);
        return format === 'custom' ? `${prefix}${text}${suffix}` : text;
      },
      [formatter, format, prefix, suffix]
    );

    /** The plain editable form: whole percent for percentages, locale decimal. */
    const toEditable = useCallback(
      (num: number) => {
        const shown = isPercent ? Math.round(num * 100 * 1e9) / 1e9 : num;
        return String(shown).replace('.', separatorsFor(locale).decimal);
      },
      [isPercent, locale]
    );

    // What is being typed while the input has focus; otherwise the value,
    // formatted. Derived during render: filled in by an effect, a
    // server-rendered edit form showed a blank input.
    const [draft, setDraft] = useState<string | null>(null);
    const displayValue = draft ?? (typeof value === 'number' ? formatNumber(value) : '');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const input = e.target.value;
      setDraft(input);
      const parsed = parseLocaleNumber(input, locale);
      // Out-of-range values are reported by validation (implied min/max),
      // not silently clamped while the user is still typing. Precision is
      // what the field shows: it stored more — 2.5 in an integer field that
      // showed 3, 19.999 behind "20.00", 0.12300000000000001 for 12.3%.
      const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
      onChange(parsed === null ? null : isPercent ? roundTo(parsed / 100, digits + 2) : roundTo(parsed, digits));
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-number-format-field">
        {(a11y) => (
          <input
            ref={ref}
            type="text"
            inputMode={numericKeyboard(field.props?.min)}
            {...a11y.inputProps}
            value={displayValue}
            onChange={handleChange}
            onFocus={() => setDraft(typeof value === 'number' ? toEditable(value) : '')}
            onBlur={() => {
              setDraft(null);
              onBlur?.();
            }}
            placeholder={placeholder}
            className={cn('kwf-input', error && 'kwf-input-error')}
          />
        )}
      </FieldWrapper>
    );
  }
);

export default NumberFormatField;
