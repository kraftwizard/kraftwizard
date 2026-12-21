import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { compilePattern } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { OutputValue } from '../internal/OutputValue';

/**
 * TextField — a single-line text input.
 *
 * `minLength`, `maxLength` and `pattern` are also enforced by validation
 * (the descriptor's `impliedRules`); the form renders with `noValidate`, so
 * as bare HTML attributes they never ran. The browser still tests `pattern`
 * as the value changes, so a pattern that could backtrack exponentially is
 * left off the input, as validation leaves it out.
 */
export const TextField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<string>>(
  function TextField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { placeholder, maxLength, minLength, pattern, autoComplete, displayOnly, unit } = field.props || {};

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => displayOnly ? (
          <OutputValue id={a11y.inputProps.id} text={String(value ?? '')} unit={unit} describedBy={a11y.inputProps['aria-describedby']} />
        ) : (
          <input
            ref={ref}
            type="text"
            {...a11y.inputProps}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            placeholder={placeholder}
            maxLength={maxLength}
            minLength={minLength}
            pattern={typeof pattern === 'string' && compilePattern(pattern) ? pattern : undefined}
            autoComplete={autoComplete as string | undefined}
            className={cn('kwf-input', error && 'kwf-input-error')}
          />
        )}
      </FieldWrapper>
    );
  }
);

export default TextField;
