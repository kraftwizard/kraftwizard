import React, { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useChildConditions, useRenderMode } from '@kraftwizard/forms-core';
import { cn } from '../utils';

const GAPS: Record<string, string> = { none: '0px', sm: '0.5rem', md: '1rem', lg: '1.5rem' };

/**
 * ContainerField Component
 * Generic container for grouping fields
 * Supports layout: 'row' for horizontal alignment and layout: 'column' for vertical (default)
 *
 * In a row, each child takes its `columnSpan` share of the width (12 is the
 * whole row), or shares the row equally, wrapping onto a new line below
 * 12rem. A child a condition hides takes no room. Every child used to get an
 * equal cell that never wrapped, its span ignored — and a hidden child's
 * empty cell left a hole.
 */
export const ContainerField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void, 'container'>>(
  function ContainerField({ field, children }, ref) {
    const {
      padding = 4,
      margin = 0,
      background,
      border,
      borderRadius,
      layout = 'column',
      gap = 'md',
    } = field.props || {};

    const paddingClasses = {
      0: 'p-0',
      1: 'p-1',
      2: 'p-2',
      3: 'p-3',
      4: 'p-4',
      5: 'p-5',
      6: 'p-6',
      8: 'p-8',
    };

    const marginClasses = {
      0: 'm-0',
      1: 'm-1',
      2: 'm-2',
      3: 'm-3',
      4: 'm-4',
      5: 'm-5',
      6: 'm-6',
      8: 'm-8',
    };

    const gapClasses = {
      none: 'gap-0',
      sm: 'gap-2',
      md: 'gap-4',
      lg: 'gap-6',
    };

    const isRowLayout = layout === 'row';
    const gapSize = GAPS[gap as string] ?? GAPS.md;
    const states = useChildConditions(field.children);
    const isDesign = useRenderMode().mode === 'design';

    /**
     * A row cell's flex: its share of the row less its share of the gaps.
     * Through `--kwf-cell-flex`, which the stylesheet sets to the full row
     * when the row is narrow, so the cells stack on a phone.
     */
    const cellFlex = (index: number) => {
      const span = Number(field.children?.[index]?.props?.columnSpan);
      if (!(span > 0 && span <= 12)) return '1 1 12rem';
      const share = span / 12;
      return `var(--kwf-cell-flex, 0 0 calc(${share * 100}% - ${gapSize} * ${1 - share}))`;
    };

    return (
      <div
        ref={ref}
        className={cn(
          'kwf-container',
          paddingClasses[padding as keyof typeof paddingClasses] || paddingClasses[4],
          marginClasses[margin as keyof typeof marginClasses] || marginClasses[0],
          border && 'border border-kwf-border',
          borderRadius && 'rounded-kwf',
          isRowLayout ? 'kwf-container-row flex flex-wrap items-start' : 'block',
          isRowLayout ? gapClasses[gap as keyof typeof gapClasses] || gapClasses.md : 'space-y-4',
          field.className
        )}
        style={{
          backgroundColor: background as string,
          gap: isRowLayout ? gapSize : undefined,
          ...field.style,
        }}
      >
        {isRowLayout
          ? React.Children.toArray(children).map((child, index) =>
              // Off the canvas, a hidden child gets no cell; the canvas shows it.
              !isDesign && states[index] && !states[index].visible ? null : (
                <div key={field.children?.[index]?.id ?? index} className="kwf-container-cell min-w-0" style={{ flex: cellFlex(index) }}>
                  {child}
                </div>
              )
            )
          : children}
      </div>
    );
  }
);

export default ContainerField;

