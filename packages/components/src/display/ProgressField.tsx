import { forwardRef } from 'react';
import { useT, type FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * ProgressField Component
 * Display progress bar or circle
 */
export const ProgressField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<number, 'progress'>>(
  function ProgressField({ field, value }, ref) {
    const {
      label,
      variant = 'line',
      showValue = true,
      max = 100,
      size = 'md',
      color,
    } = field.props || {};

    // Display, not input: the designer's `props.value`, unless an action or a
    // computed expression drives the field's value at runtime. It used to
    // read only the form value, so the designer's Value setting did nothing
    // and every progress bar added a stray `0` to the submitted data.
    const current =
      typeof value === 'number' ? value : Number((field.props as Record<string, unknown> | undefined)?.value ?? 0) || 0;
    const maxVal = Number(max) || 100;
    const percentage = Math.min(Math.max((current / maxVal) * 100, 0), 100);

    const sizeClasses = {
      sm: 'h-1',
      md: 'h-2',
      lg: 'h-3',
    };

    // The designer offers a colour for the bar; it was persisted and ignored.
    // Named colours resolve to theme tokens where one exists, so a themed form
    // stays coherent; anything else is passed through as a CSS colour.
    const namedColors: Record<string, string> = {
      blue: 'var(--kwf-primary, #1976d2)',
      green: 'var(--kwf-success, #2e7d32)',
      yellow: 'var(--kwf-warning, #ed6c02)',
      red: 'var(--kwf-error, #d32f2f)',
      purple: 'var(--kwf-secondary, #9c27b0)',
    };
    const barColor =
      typeof color === 'string' && color
        ? namedColors[color] ?? color
        : 'var(--kwf-primary, #1976d2)';

    const circleSizes = {
      sm: 48,
      md: 64,
      lg: 96,
    };

    const t = useT();
    const name = (label as string) || t('ui.progress', 'Progress');
    // One progressbar per variant: the circle had none, so a screen reader
    // found an SVG and a loose percentage.
    const progressbar = {
      role: 'progressbar',
      'aria-valuenow': Math.round(percentage),
      'aria-valuemin': 0,
      'aria-valuemax': 100,
      'aria-label': name,
    } as const;

    if (variant === 'circle') {
      const circleSize = circleSizes[size as keyof typeof circleSizes] || circleSizes.md;
      const strokeWidth = circleSize > 60 ? 6 : 4;
      const radius = (circleSize - strokeWidth) / 2;
      const circumference = radius * 2 * Math.PI;
      const offset = circumference - (percentage / 100) * circumference;

      return (
        <div
          ref={ref}
          className={cn('kwf-progress kwf-progress-circle flex flex-col items-center gap-2', field.className)}
          style={field.style}
        >
          {label && <span className="text-sm text-kwf-text-secondary">{label}</span>}
          <div className="relative" style={{ width: circleSize, height: circleSize }} {...progressbar}>
            <svg width={circleSize} height={circleSize} className="-rotate-90" aria-hidden="true">
              <circle
                cx={circleSize / 2}
                cy={circleSize / 2}
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth={strokeWidth}
                className="text-kwf-border"
              />
              <circle
                cx={circleSize / 2}
                cy={circleSize / 2}
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth={strokeWidth}
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                strokeLinecap="round"
                className="transition-all duration-300"
                style={{ color: barColor }}
              />
            </svg>
            {showValue && (
              <span className="absolute inset-0 flex items-center justify-center text-sm font-medium text-kwf-text" aria-hidden="true">
                {Math.round(percentage)}%
              </span>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        ref={ref}
        className={cn('kwf-progress kwf-progress-line', field.className)}
        style={field.style}
      >
        {(label || showValue) && (
          <div className="flex justify-between mb-1">
            {label && <span className="text-sm text-kwf-text-secondary">{label}</span>}
            {showValue && (
              <span className="text-sm font-medium text-kwf-text">{Math.round(percentage)}%</span>
            )}
          </div>
        )}
        {/* The bar is the progress indicator, so the ARIA role belongs here
            rather than on the wrapper. Without it, assistive technology sees
            two decorative divs and no value. */}
        <div
          {...progressbar}
          className={cn(
            'w-full bg-kwf-border rounded-full overflow-hidden',
            sizeClasses[size as keyof typeof sizeClasses] || sizeClasses.md
          )}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${percentage}%`, backgroundColor: barColor }}
          />
        </div>
      </div>
    );
  }
);

export default ProgressField;

