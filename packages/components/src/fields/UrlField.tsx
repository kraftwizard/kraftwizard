import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

/**
 * UrlField — a web address.
 *
 * The stored value is always a full URL. The `https://` shown in front used
 * to be decoration only: typing "www.example.com" stored exactly that, with
 * no scheme, and pasting a full URL displayed "https:// https://…". Now the
 * prefix shows only while the value has no scheme, and is added to the value
 * when the field is left.
 */
export const UrlField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<string>>(
  function UrlField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { placeholder } = field.props || {};
    const protocol = String(field.props?.protocol ?? 'https://');
    const current = value ?? '';
    const needsScheme = current !== '' && !HAS_SCHEME.test(current);

    const handleBlur = () => {
      const trimmed = current.trim();
      if (trimmed && !HAS_SCHEME.test(trimmed)) onChange(`${protocol}${trimmed.replace(/^\/+/, '')}`);
      else if (trimmed !== current) onChange(trimmed);
      onBlur?.();
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <div className="flex">
            {needsScheme ? (
              <span className="kwf-input-adornment rounded-s-kwf border-e-0" aria-hidden="true">
                {protocol}
              </span>
            ) : null}
            <input
              ref={ref}
              type="url"
              inputMode="url"
              autoComplete="url"
              {...a11y.inputProps}
              value={current}
              onChange={(e) => onChange(e.target.value)}
              onBlur={handleBlur}
              placeholder={placeholder ?? `${protocol}example.com`}
              className={cn('kwf-input', needsScheme && 'rounded-s-none', error && 'kwf-input-error')}
            />
          </div>
        )}
      </FieldWrapper>
    );
  }
);

export default UrlField;
