import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useEditable, useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { CloseIcon } from '../internal/icons';

/**
 * SearchField — a text input with a search icon and a clear button.
 *
 * The clear button used to work on a disabled or read-only field, wiping a
 * value the user was not allowed to change.
 */
export const SearchField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<string>>(
  function SearchField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { placeholder } = field.props || {};
    const { canEdit } = useEditable({ disabled, readOnly });
    const t = useT();

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <div className="relative">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-kwf-text-secondary pointer-events-none" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
            <input
              ref={ref}
              type="search"
              {...a11y.inputProps}
              value={value ?? ''}
              onChange={(e) => onChange(e.target.value)}
              onBlur={onBlur}
              placeholder={placeholder ?? t('ui.search', 'Search…')}
              className={cn('kwf-input ps-10 pe-10', error && 'kwf-input-error')}
            />
            {value && canEdit ? (
              <button
                type="button"
                onClick={() => onChange('')}
                className="absolute end-3 top-1/2 -translate-y-1/2 p-1 text-kwf-text-secondary hover:text-kwf-text transition-colors"
                aria-label={t('ui.clear', 'Clear')}
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            ) : null}
          </div>
        )}
      </FieldWrapper>
    );
  }
);

export default SearchField;
