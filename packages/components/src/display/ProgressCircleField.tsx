import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * ProgressCircleField - Circular progress indicator.
 *
 * Options come from `field.props` (see `ProgressCircleProps` in
 * @kraftwizard/forms-core). The value itself is the field value.
 */
export function ProgressCircleField({
  field,
  value: runtimeValue,
}: FieldComponentProps<number, 'progressCircle'>) {
  const {
    label,
    max = 100,
    size = 120,
    strokeWidth = 10,
    showValue = true,
    valueFormat = 'percentage',
    color = 'var(--kwf-primary-solid, #6844e6)',
    trackColor = 'var(--kwf-border, #e5e7eb)',
    animated = true,
  } = field.props ?? {};

  // Designer value unless something drives it at runtime (see ProgressField).
  const value =
    typeof runtimeValue === 'number'
      ? runtimeValue
      : Number((field.props as Record<string, unknown> | undefined)?.value ?? 0) || 0;
  const normalizedValue = Math.min(Math.max(value, 0), max);
  const percentage = max > 0 ? (normalizedValue / max) * 100 : 0;

  // A hand-written schema can give any numbers: a ring at least 8px across,
  // never wider than half of it, so the radius is never negative.
  const diameter = Math.max(Number(size) || 120, 8);
  const ring = Math.min(Math.max(Number(strokeWidth) || 10, 1), diameter / 2 - 1);
  const radius = (diameter - ring) / 2;
  const circumference = radius * 2 * Math.PI;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  const formatValue = () => {
    switch (valueFormat) {
      case 'value':
        return String(normalizedValue);
      case 'fraction':
        return `${normalizedValue}/${max}`;
      case 'percentage':
      default:
        return `${Math.round(percentage)}%`;
    }
  };

  const readout = formatValue();

  return (
    <div
      className={cn('kwf-field kwf-progress-circle-field', field.props?.className, field.className)}
    >
      {label && <span className="kwf-label">{label}</span>}
      <div className="kwf-progress-circle-container" style={{ width: diameter, height: diameter }}>
        <svg
          className="kwf-progress-circle-svg"
          width={diameter}
          height={diameter}
          viewBox={`0 0 ${diameter} ${diameter}`}
          role="progressbar"
          aria-valuenow={normalizedValue}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuetext={readout}
          aria-label={label}
        >
          {/* Background track */}
          <circle
            className="kwf-progress-circle-track"
            cx={diameter / 2}
            cy={diameter / 2}
            r={radius}
            fill="none"
            stroke={trackColor}
            strokeWidth={ring}
          />
          {/* Progress */}
          <circle
            className={cn('kwf-progress-circle-progress', animated && 'kwf-animated')}
            cx={diameter / 2}
            cy={diameter / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={ring}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            transform={`rotate(-90 ${diameter / 2} ${diameter / 2})`}
            style={{ transition: animated ? 'stroke-dashoffset 0.5s ease' : 'none' }}
          />
        </svg>
        {showValue && (
          <div className="kwf-progress-circle-value" aria-hidden="true">
            {readout}
          </div>
        )}
      </div>
    </div>
  );
}

export default ProgressCircleField;
