import React, { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * DividerField Component
 * Visual separator line between form sections
 *
 * The designer's Divider settings offer line style, thickness and colour. Those
 * were persisted to the schema and read by nothing — the divider always drew a
 * 1px solid border token. They are honoured here.
 */
export const DividerField = /* @__PURE__ */ forwardRef<HTMLHRElement, FieldComponentProps<void>>(
  function DividerField({ field }, ref) {
    const {
      label,
      orientation = 'horizontal',
      style: lineStyle = 'solid',
      thickness = 1,
      color,
    } = field.props || {};

    const vertical = orientation === 'vertical';
    const width = Math.max(1, Number(thickness) || 1);

    // A styled rule has to be drawn as a border: `bg-kwf-border` on a 1px box
    // cannot be dashed or dotted.
    const lineStyles: React.CSSProperties = {
      borderStyle: lineStyle as React.CSSProperties['borderStyle'],
      borderColor: (color as string) || 'var(--kwf-border, #e0e0e0)',
      ...(vertical
        ? { borderLeftWidth: width, borderRightWidth: 0, borderTopWidth: 0, borderBottomWidth: 0 }
        : { borderTopWidth: width, borderRightWidth: 0, borderBottomWidth: 0, borderLeftWidth: 0 }),
    };

    if (vertical) {
      return (
        <div
          ref={ref as React.Ref<HTMLDivElement>}
          className={cn('kwf-divider kwf-divider-vertical h-full mx-2', field.className)}
          role="separator"
          aria-orientation="vertical"
          style={{ ...lineStyles, ...field.style }}
        />
      );
    }

    if (label) {
      return (
        <div
          className={cn('kwf-divider kwf-divider-with-label flex items-center my-4', field.className)}
          style={field.style}
        >
          <div className="flex-1" style={lineStyles} />
          <span className="px-3 text-sm text-kwf-text-secondary">{label}</span>
          <div className="flex-1" style={lineStyles} />
        </div>
      );
    }

    return (
      <hr
        ref={ref}
        className={cn('kwf-divider my-4', field.className)}
        role="separator"
        aria-orientation="horizontal"
        style={{ ...lineStyles, ...field.style }}
      />
    );
  }
);

export default DividerField;
