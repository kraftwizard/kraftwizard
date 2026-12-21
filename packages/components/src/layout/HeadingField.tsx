import React, { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * HeadingField Component
 * Section heading for forms
 */
export const HeadingField = /* @__PURE__ */ forwardRef<HTMLHeadingElement, FieldComponentProps<void>>(
  function HeadingField({ field }, ref) {
    const { label, level = 2, content } = field.props || {};

    const text = label || content;
    const headingLevel = Math.min(Math.max(level as number, 1), 6);

    const sizeClasses = {
      1: 'text-3xl font-bold',
      2: 'text-2xl font-semibold',
      3: 'text-xl font-semibold',
      4: 'text-lg font-medium',
      5: 'text-base font-medium',
      6: 'text-sm font-medium',
    };

    // A lookup map, not a computed `h${n}` template — the latter widens to the
    // full JSX.IntrinsicElements union and blows the type-complexity limit (TS2590).
    const headingTags = { 1: 'h1', 2: 'h2', 3: 'h3', 4: 'h4', 5: 'h5', 6: 'h6' } as const;
    const Tag = headingTags[headingLevel as keyof typeof headingTags] ?? 'h2';

    return (
      <Tag
        ref={ref as React.Ref<HTMLHeadingElement>}
        className={cn(
          'kwf-heading text-kwf-text mb-2',
          sizeClasses[headingLevel as keyof typeof sizeClasses],
          field.className
        )}
        style={field.style}
      >
        {text}
      </Tag>
    );
  }
);

export default HeadingField;

