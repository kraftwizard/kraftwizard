import { forwardRef, useState } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/** PasswordField — a password input with a show/hide toggle. */
export const PasswordField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<string>>(
  function PasswordField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const [showPassword, setShowPassword] = useState(false);
    const t = useT();
    const { placeholder, autoComplete = 'current-password', minLength, maxLength } = field.props || {};

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <div className="relative">
            <input
              ref={ref}
              type={showPassword ? 'text' : 'password'}
              {...a11y.inputProps}
              value={value ?? ''}
              onChange={(e) => onChange(e.target.value)}
              onBlur={onBlur}
              placeholder={placeholder ?? '••••••••'}
              autoComplete={autoComplete as string}
              minLength={minLength}
              maxLength={maxLength}
              className={cn('kwf-input pe-10', error && 'kwf-input-error')}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              disabled={disabled}
              className="kwf-icon-btn absolute end-2 top-1/2 -translate-y-1/2 text-kwf-text-secondary hover:text-kwf-text transition-colors disabled:opacity-50"
              aria-label={showPassword ? t('ui.hidePassword', 'Hide password') : t('ui.showPassword', 'Show password')}
              aria-pressed={showPassword}
              aria-controls={a11y.inputId}
            >
              {showPassword ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
        )}
      </FieldWrapper>
    );
  }
);

export default PasswordField;
