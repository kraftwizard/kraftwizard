import { useState } from 'react';
import * as Slider from '@radix-ui/react-slider';
import type { FieldComponentProps, RangeValue } from '@kraftwizard/forms-core';
import { useEditable, useT, useTextDirection } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/**
 * RangeField — a `{ min, max }` pair chosen with two handles.
 *
 * Built on Radix Slider with two thumbs. The previous handles were `div`s
 * that claimed `role="slider"` but only responded to a mouse: no keyboard,
 * no touch, still focusable when disabled, and read-only ignored.
 * `showLabels` prints the bounds under the track; `showInputs` adds number
 * inputs for exact values, applied when the input is left or Enter is
 * pressed: applied on each keystroke, typing 75 into Max with Min at 20 went
 * through 7, which swapped the ends.
 */
export function RangeField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<RangeValue, 'range'>) {
  const { min = 0, max = 100, step = 1, showLabels = true, showInputs = false } = field.props ?? {};
  const lo = Number(min);
  const hi = Number(max);
  const stepVal = Number(step) || 1;
  const current = {
    min: typeof value?.min === 'number' ? value.min : lo,
    max: typeof value?.max === 'number' ? value.max : hi,
  };
  const { canEdit, editableProps } = useEditable({ disabled, readOnly });
  const dir = useTextDirection();
  const t = useT();
  // What is being typed into one of the number inputs, until it is applied.
  const [draft, setDraft] = useState<{ end: 'min' | 'max'; text: string } | null>(null);

  const set = (next: RangeValue) => {
    if (!canEdit) return;
    const a = Math.max(lo, Math.min(next.min, hi));
    const b = Math.max(lo, Math.min(next.max, hi));
    onChange({ min: Math.min(a, b), max: Math.max(a, b) });
  };

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-range-field" asGroup>
      {(a11y) => (
        <div
          role="group"
          aria-labelledby={a11y.labelId}
          aria-invalid={a11y.inputProps['aria-invalid']}
          aria-errormessage={a11y.inputProps['aria-errormessage']}
          aria-describedby={a11y.inputProps['aria-describedby']}
        >
          <Slider.Root
            dir={dir}
            id={a11y.inputId}
            value={[current.min, current.max]}
            onValueChange={([a, b]) => set({ min: a, max: b })}
            onValueCommit={() => onBlur?.()}
            min={lo}
            max={hi}
            step={stepVal}
            minStepsBetweenThumbs={0}
            disabled={disabled}
            className={cn('relative flex items-center select-none touch-none w-full h-5', disabled && 'opacity-50 cursor-not-allowed')}
          >
            <Slider.Track className="bg-kwf-control-border relative grow rounded-full h-2">
              <Slider.Range className="absolute bg-kwf-primary-solid rounded-full h-full" />
            </Slider.Track>
            {(['min', 'max'] as const).map((end) => (
              <Slider.Thumb
                key={end}
                aria-label={end === 'min' ? t('ui.minimum', 'Minimum') : t('ui.maximum', 'Maximum')}
                {...editableProps}
                className="block w-5 h-5 bg-kwf-background border-2 border-kwf-primary-solid rounded-full shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-kwf-primary"
              />
            ))}
          </Slider.Root>
          {showLabels ? (
            <div className="flex justify-between mt-1 text-xs text-kwf-text-secondary" aria-hidden="true">
              <span>{lo}</span>
              <span>{hi}</span>
            </div>
          ) : null}
          {showInputs ? (
            <div className="kwf-range-inputs">
              {(['min', 'max'] as const).map((end) => (
                <label key={end} className="kwf-range-input-group">
                  <span className="kwf-range-input-label">{end === 'min' ? t('ui.minimum', 'Minimum') : t('ui.maximum', 'Maximum')}</span>
                  <input
                    type="number"
                    value={draft?.end === end ? draft.text : current[end]}
                    onChange={(e) => setDraft({ end, text: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                    }}
                    onBlur={() => {
                      if (draft?.end === end) {
                        const n = parseFloat(draft.text);
                        if (!Number.isNaN(n)) set({ ...current, [end]: n });
                        setDraft(null);
                      }
                      onBlur?.();
                    }}
                    disabled={disabled}
                    readOnly={readOnly}
                    min={lo}
                    max={hi}
                    step={stepVal}
                    className="kwf-range-input"
                  />
                </label>
              ))}
            </div>
          ) : null}
          {/* Not live: each thumb says its own value, and this repeated
              both on every step. */}
          <div className="kwf-range-value-display" aria-hidden="true">
            {current.min} – {current.max}
          </div>
        </div>
      )}
    </FieldWrapper>
  );
}

export default RangeField;
