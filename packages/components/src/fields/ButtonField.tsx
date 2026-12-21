import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { safeRel, safeUrl } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * ButtonField Component
 * Button component for form actions
 */
export const ButtonField = /* @__PURE__ */ forwardRef<HTMLButtonElement, FieldComponentProps<void>>(
  function ButtonField({ field, disabled, isSubmitting }, ref) {
    const {
      label,
      variant = 'primary',
      size = 'md',
      // `buttonType`, not `type`. This component read `type` while the schema
      // type, the registry default, the builder templates and every example
      // said `buttonType`, so the key never matched: every submit button in
      // the library rendered as `type="button"` and quietly did nothing.
      buttonType = 'button',
      onClick,
      href,
      target,
    } = field.props || {};

    const resolvedType = buttonType as 'button' | 'submit' | 'reset' | 'link';
    const isLoading = resolvedType === 'submit' && isSubmitting;

    const sizeClasses = {
      sm: 'px-3 py-1.5 text-sm',
      md: 'px-4 py-2 text-base',
      lg: 'px-6 py-3 text-lg',
    };

    const variantClasses = {
      primary:
        'bg-kwf-primary-solid text-kwf-on-primary hover:bg-kwf-primary-solid-hover focus:ring-kwf-primary',
      secondary:
        'bg-kwf-secondary-solid text-kwf-on-primary hover:brightness-90 focus:ring-kwf-secondary',
      outline:
        'bg-transparent text-kwf-primary border border-kwf-primary hover:bg-kwf-primary/10 focus:ring-kwf-primary',
      ghost:
        'bg-transparent text-kwf-text hover:bg-kwf-surface focus:ring-kwf-text',
      danger:
        'bg-kwf-error-solid text-kwf-on-primary hover:brightness-90 focus:ring-kwf-error',
    };

    const handleClick = () => {
      if (onClick && typeof onClick === 'function') {
        onClick();
      }
    };

    const classes = cn(
      // Transparent border by default, so bordered and borderless variants
      // (and the Reset button) are the same height.
      'kwf-button inline-flex items-center justify-center gap-2 font-medium rounded-kwf transition-colors border border-transparent no-underline',
      // A solid ring, set off from the button's own fill by a gap in the
      // page colour; at 20–30 % opacity it measured under 2:1.
      'focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-kwf-background',
      sizeClasses[size as keyof typeof sizeClasses] || sizeClasses.md,
      variantClasses[variant as keyof typeof variantClasses] || variantClasses.primary,
      (disabled || isLoading) && 'opacity-50 cursor-not-allowed'
    );

    // A navigation button: a real link styled as a button. The designer's
    // "Link/Navigate" action wrote keys nothing read. The URL is checked, so
    // a schema cannot smuggle in `javascript:`.
    if (resolvedType === 'link') {
      const url = safeUrl(href as string | undefined);
      return (
        <div className={cn('kwf-field', field.className)}>
          <a
            href={disabled ? undefined : url}
            target={target as string | undefined}
            rel={safeRel(target as string | undefined)}
            aria-disabled={disabled || !url || undefined}
            className={classes}
            style={field.style}
          >
            {label || 'Link'}
          </a>
        </div>
      );
    }

    return (
      <div className={cn('kwf-field', field.className)}>
        <button
          ref={ref}
          type={resolvedType as 'button' | 'submit' | 'reset'}
          disabled={disabled || isLoading}
          onClick={resolvedType === 'button' ? handleClick : undefined}
          className={classes}
          style={field.style}
        >
          {isLoading && (
            <svg
              className="animate-spin h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          )}
          {label || 'Button'}
        </button>
      </div>
    );
  }
);

export default ButtonField;

