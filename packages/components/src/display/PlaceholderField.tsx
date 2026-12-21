import { useState, useEffect } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { asCount } from '../internal/schemaNode';

/**
 * PlaceholderField - Skeleton/placeholder content for loading states.
 *
 * Options come from `field.props` (see `PlaceholderProps` in @kraftwizard/forms-core).
 * Note `props.type` is the skeleton *shape*, distinct from `field.type`.
 */
/** The shape each alias stands for: they all drew text lines. */
const ALIAS_SHAPES: Record<string, string> = {
  placeholderGraph: 'graph',
  placeholderGrid: 'table',
  placeholderParagraph: 'text',
};

export function PlaceholderField({ field }: FieldComponentProps<void, 'placeholder'>) {
  const {
    label,
    className,
    type = ALIAS_SHAPES[field.type] ?? 'text',
    width,
    height,
    animated = true,
  } = field.props ?? {};
  // Whole numbers within reason: -1 or 2.5 threw building the array, and
  // 1e7 hung the page.
  const lines = asCount(field.props?.lines, 3);
  const rows = asCount(field.props?.rows, 3);
  const cols = asCount(field.props?.cols, 3, 12);

  const baseClass = cn(
    'kwf-placeholder',
    animated && 'kwf-placeholder-animated',
    className,
    field.className
  );

  const renderPlaceholder = () => {
    switch (type) {
      case 'graph':
        return (
          <GraphPlaceholder
            baseClass={baseClass}
            width={width}
            height={height}
          />
        );

      case 'image':
        return (
          <div
            className={cn(baseClass, 'kwf-placeholder-image')}
            style={{ width: width || '100%', height: height || 200 }}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="kwf-placeholder-image-icon">
              <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z" />
            </svg>
          </div>
        );

      case 'card':
        return (
          <div
            className={cn(baseClass, 'kwf-placeholder-card')}
            style={{ width: width || '100%' }}
          >
            <div className="kwf-placeholder-card-image" style={{ height: height || 120 }} />
            <div className="kwf-placeholder-card-content">
              <div className="kwf-placeholder-line kwf-placeholder-line-title" />
              <div className="kwf-placeholder-line" />
              <div className="kwf-placeholder-line kwf-placeholder-line-short" />
            </div>
          </div>
        );

      case 'avatar':
        return (
          <div className="kwf-placeholder-avatar-group">
            <div
              className={cn(baseClass, 'kwf-placeholder-avatar')}
              style={{ width: width || 48, height: height || 48 }}
            />
            <div className="kwf-placeholder-avatar-text">
              <div className="kwf-placeholder-line kwf-placeholder-line-name" />
              <div className="kwf-placeholder-line kwf-placeholder-line-role" />
            </div>
          </div>
        );

      case 'table':
        return (
          <div className={cn(baseClass, 'kwf-placeholder-table')}>
            <div className="kwf-placeholder-table-header">
              {[...Array(cols)].map((_, i) => (
                <div key={i} className="kwf-placeholder-table-cell kwf-placeholder-header-cell" />
              ))}
            </div>
            {[...Array(rows)].map((_, rowIdx) => (
              <div key={rowIdx} className="kwf-placeholder-table-row">
                {[...Array(cols)].map((_, colIdx) => (
                  <div key={colIdx} className="kwf-placeholder-table-cell" />
                ))}
              </div>
            ))}
          </div>
        );

      case 'text':
      default:
        return (
          <div className={cn(baseClass, 'kwf-placeholder-text')}>
            {[...Array(lines)].map((_, i) => (
              <div
                key={i}
                className={cn(
                  'kwf-placeholder-line',
                  i === lines - 1 && 'kwf-placeholder-line-short'
                )}
              />
            ))}
          </div>
        );
    }
  };

  return (
    <div className="kwf-field kwf-placeholder-field">
      {label && <label className="kwf-label">{label}</label>}
      {renderPlaceholder()}
    </div>
  );
}

/**
 * Graph Placeholder Component - Client-only to avoid hydration errors
 */
function GraphPlaceholder({
  baseClass,
  width,
  height,
}: {
  baseClass: string;
  width?: string | number;
  height?: string | number;
}) {
  const [heights, setHeights] = useState<number[]>([]);

  useEffect(() => {
    // Only generate random heights on client side
    setHeights([...Array(7)].map(() => 30 + Math.random() * 60));
  }, []);

  // Use deterministic heights during SSR
  const barHeights = heights.length > 0 
    ? heights 
    : [45, 60, 35, 75, 50, 65, 40]; // Fixed heights for SSR

  return (
    <div
      className={cn(baseClass, 'kwf-placeholder-graph')}
      style={{ width: width || '100%', height: height || 200 }}
    >
      <div className="kwf-placeholder-graph-bars">
        {barHeights.map((h, i) => (
          <div
            key={i}
            className="kwf-placeholder-bar"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
      <div className="kwf-placeholder-graph-axis-x" />
      <div className="kwf-placeholder-graph-axis-y" />
    </div>
  );
}

export default PlaceholderField;

