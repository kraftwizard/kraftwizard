import React, { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useLocale } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { numericKeyboard } from '../internal/numericKeyboard';
import { displayNumber, OutputValue } from '../internal/OutputValue';

/**
 * NumberField — a numeric input. `min`/`max` are enforced by validation
 * (implied rules); clearing stores `null`, never 0, so "empty" and "zero"
 * stay distinct.
 */
export const NumberField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<number | null>>(
  function NumberField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { placeholder, min, max, step = 1, unit, decimals, displayOnly } = field.props || {};
    const locale = useLocale();

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      if (raw === '') {
        onChange(null);
        return;
      }
      const num = parseFloat(raw);
      if (!Number.isNaN(num)) onChange(num);
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => {
          if (displayOnly) {
            return <OutputValue id={a11y.inputProps.id} text={displayNumber(value, decimals, locale)} unit={unit} describedBy={a11y.inputProps['aria-describedby']} />;
          }
          const input = (
            <input
              ref={ref}
              type="number"
              inputMode={numericKeyboard(min)}
              {...a11y.inputProps}
              value={value ?? ''}
              onChange={handleChange}
              onBlur={onBlur}
              // A mouse wheel over a focused number input silently changes it.
              onWheel={(e) => (e.target as HTMLInputElement).blur()}
              placeholder={placeholder}
              min={min}
              max={max}
              step={step}
              className={cn('kwf-input', error && 'kwf-input-error', unit && 'rounded-e-none')}
            />
          );
          return unit ? (
            <div className="flex">
              {input}
              <span className="kwf-input-adornment rounded-e-kwf border-s-0">{String(unit)}</span>
            </div>
          ) : (
            input
          );
        }}
      </FieldWrapper>
    );
  }
);

export default NumberField;
