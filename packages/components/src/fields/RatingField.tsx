import React, { forwardRef, useRef, useState } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useEditable } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

const SHAPES: Record<string, React.ReactNode> = {
  star: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />,
  heart: <path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.6 4.5c2.2 0 3.6 1.3 4.4 2.5.8-1.2 2.2-2.5 4.4-2.5 3.6 0 5.7 3.8 4.2 7.2C19.5 16.4 12 21 12 21z" />,
};

/**
 * RatingField — 1 to `max` stars (or hearts, via `icon`), as a radio group.
 *
 * Unrated is `null`, not 0, so a required rating can fail: the default of 0
 * counted as a value and an untouched required rating submitted. The fill
 * colour is the `--kwf-rating` theme token (it was a hard-coded Tailwind
 * yellow).
 *
 * With `allowHalf`, a click on a star's left half and each arrow key step by
 * halves. The star holding the value — 4 for 3.5 — is the group's one tab
 * stop, and the arrow keys move focus with the value: they changed the value
 * and left focus behind, and a value of 3.5 left no star reachable at all.
 */
export const RatingField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<number | null>>(
  function RatingField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const [hover, setHover] = useState<number | null>(null);
    const { max = 5, allowHalf = false, icon = 'star' } = field.props || {};
    const maxStars = Math.max(1, Number(max) || 5);
    const rated = typeof value === 'number' ? value : 0;
    const shown = hover ?? rated;
    const step = allowHalf ? 0.5 : 1;
    // The star a value falls on: 4 for 3.5, none for unrated.
    const current = rated > 0 ? Math.min(Math.ceil(rated), maxStars) : 0;
    const group = useRef<HTMLDivElement | null>(null);
    const setGroup = (node: HTMLDivElement | null) => {
      group.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    };
    const amountLabel = (amount: number) => `${amount} ${amount === 1 ? noun[0] : noun[1]}`;
    /** The value a click or hover at `clientX` on `star` means: its left half is a half. */
    const valueAt = (star: number, target: HTMLElement, clientX: number) => {
      if (!allowHalf) return star;
      const box = target.getBoundingClientRect();
      return box.width > 0 && clientX - box.left < box.width / 2 ? star - 0.5 : star;
    };
    const { canEdit, editableProps } = useEditable({ disabled, readOnly });
    const shape = SHAPES[icon as string] ?? SHAPES.star;
    const noun = icon === 'heart' ? ['heart', 'hearts'] : ['star', 'stars'];

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (!canEdit) return;
      const delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!delta) return;
      e.preventDefault();
      const next = Math.min(Math.max(rated + delta * step, 0), maxStars);
      onChange(next === 0 ? null : next);
      const stars = group.current?.querySelectorAll<HTMLElement>('[role="radio"]');
      stars?.[Math.max(Math.ceil(next), 1) - 1]?.focus();
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} asGroup>
        {(a11y) => (
          <div
            ref={setGroup}
            id={a11y.inputId}
            role="radiogroup"
            aria-labelledby={a11y.labelId}
            aria-required={a11y.inputProps['aria-required']}
            aria-invalid={a11y.inputProps['aria-invalid']}
            aria-errormessage={a11y.inputProps['aria-errormessage']}
            aria-describedby={a11y.inputProps['aria-describedby']}
            {...editableProps}
            className={cn('flex flex-wrap items-center gap-1', disabled && 'opacity-50 cursor-not-allowed')}
            onMouseLeave={() => setHover(null)}
            onBlur={onBlur}
            onKeyDown={handleKeyDown}
          >
            {Array.from({ length: maxStars }, (_, index) => {
              const star = index + 1;
              const filled = shown >= star;
              const half = allowHalf && shown >= star - 0.5 && shown < star;
              return (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={current === star}
                  // A half rating is read on the star that holds it: "3.5 stars".
                  aria-label={amountLabel(current === star ? rated : star)}
                  tabIndex={current === star || (current === 0 && index === 0) ? 0 : -1}
                  disabled={disabled}
                  onClick={(e) => {
                    if (!canEdit) return;
                    const next = valueAt(star, e.currentTarget, e.clientX);
                    onChange(next === rated ? null : next);
                  }}
                  onMouseMove={(e) => canEdit && setHover(valueAt(star, e.currentTarget, e.clientX))}
                  className={cn('p-0.5 transition-transform', canEdit ? 'cursor-pointer hover:scale-110' : 'cursor-default')}
                >
                  <svg
                    viewBox="0 0 24 24"
                    strokeWidth="2"
                    aria-hidden="true"
                    className={cn(
                      'w-6 h-6 transition-colors',
                      filled ? 'kwf-rating-on' : half ? 'kwf-rating-half' : 'fill-transparent stroke-kwf-border'
                    )}
                  >
                    {shape}
                  </svg>
                </button>
              );
            })}
            <span className="ms-1 text-sm text-kwf-text-secondary whitespace-nowrap" aria-hidden="true">
              {rated} / {maxStars}
            </span>
          </div>
        )}
      </FieldWrapper>
    );
  }
);

export default RatingField;
