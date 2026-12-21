import { forwardRef } from 'react';
import * as Slider from '@radix-ui/react-slider';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useEditable, useTextDirection } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/**
 * SliderField — a number chosen on a track (Radix Slider).
 *
 * `showMarks` draws tick marks at each step (at most 21, else evenly spaced),
 * which the designer offered and nothing drew. The value, `min`/`max` and
 * read-only are enforced; the thumb carries the label and error wiring,
 * since it is the focusable part.
 */
export const SliderField = /* @__PURE__ */ forwardRef<HTMLSpanElement, FieldComponentProps<number, 'slider'>>(
  function SliderField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { min = 0, max = 100, step = 1, showValue = true, showMarks = false, unit } = field.props || {};
    const minVal = Number(min);
    const maxVal = Number(max);
    const stepVal = Number(step) || 1;
    const current = typeof value === 'number' ? value : minVal;
    // `unit` was declared and shown nowhere: "50" for 50 kg.
    const shown = unit ? `${current} ${unit}` : String(current);
    const { canEdit, editableProps } = useEditable({ disabled, readOnly });
    const dir = useTextDirection();

    const steps = Math.round((maxVal - minVal) / stepVal);
    const markCount = steps <= 20 ? steps : 4;
    const marks = showMarks && steps > 0
      ? Array.from({ length: markCount + 1 }, (_, i) => minVal + ((maxVal - minVal) * i) / markCount)
      : [];

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <div>
            {showValue ? (
              <div className="flex justify-end -mt-6 mb-2 h-4">
                <output htmlFor={a11y.inputId} className="text-sm font-medium text-kwf-primary tabular-nums">
                  {shown}
                </output>
              </div>
            ) : null}
            <Slider.Root
              dir={dir}
              ref={ref}
              value={[current]}
              onValueChange={([next]) => {
                if (canEdit) onChange(next);
              }}
              onValueCommit={() => onBlur?.()}
              min={minVal}
              max={maxVal}
              step={stepVal}
              disabled={disabled}
              name={a11y.inputProps.name}
              className={cn('relative flex items-center select-none touch-none w-full h-5', disabled && 'opacity-50 cursor-not-allowed')}
            >
              <Slider.Track className="bg-kwf-control-border relative grow rounded-full h-2">
                <Slider.Range className="absolute bg-kwf-primary-solid rounded-full h-full" />
              </Slider.Track>
              <Slider.Thumb
                id={a11y.inputId}
                aria-labelledby={`${a11y.inputId}-label`}
                aria-valuetext={unit ? shown : undefined}
                aria-invalid={a11y.inputProps['aria-invalid']}
                aria-errormessage={a11y.inputProps['aria-errormessage']}
                aria-describedby={a11y.inputProps['aria-describedby']}
                {...editableProps}
                className={cn(
                  'block w-5 h-5 bg-kwf-background border-2 border-kwf-primary-solid rounded-full shadow-md',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-kwf-primary transition-colors'
                )}
              />
            </Slider.Root>
            {marks.length ? (
              <div className="relative h-2 mx-2.5 mt-1" aria-hidden="true">
                {marks.map((m) => (
                  <span
                    key={m}
                    className="absolute top-0 w-px h-2 bg-kwf-border"
                    style={{ left: `${((m - minVal) / (maxVal - minVal)) * 100}%` }}
                  />
                ))}
              </div>
            ) : null}
            <div className="flex justify-between mt-1" aria-hidden="true">
              <span className="text-xs text-kwf-text-secondary">{minVal}</span>
              <span className="text-xs text-kwf-text-secondary">{maxVal}</span>
            </div>
          </div>
        )}
      </FieldWrapper>
    );
  }
);

export default SliderField;
