import React, { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { safeImageSrc } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * ImageField Component
 * Display static images in forms
 */
export const ImageField = /* @__PURE__ */ forwardRef<HTMLImageElement, FieldComponentProps<void, 'image'>>(
  function ImageField({ field }, ref) {
    const {
      src,
      alt = '',
      width,
      height,
      objectFit = 'cover',
    } = field.props || {};
    // Only http(s), relative and inline `data:image/*` sources render; a
    // `javascript:` or other `data:` URL falls back to the placeholder.
    const safeSrc = safeImageSrc(src as string | undefined);

    if (!safeSrc) {
      return (
        <div
          className={cn(
            'kwf-image-placeholder flex items-center justify-center bg-kwf-surface border border-dashed border-kwf-border rounded-kwf',
            field.className
          )}
          style={{
            width: width || '100%',
            height: height || 200,
            ...field.style,
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="w-10 h-10 text-kwf-text-secondary"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
        </div>
      );
    }

    return (
      <img
        ref={ref}
        src={safeSrc}
        alt={alt as string}
        loading="lazy"
        className={cn('kwf-image rounded-kwf', field.className)}
        style={{
          width: width || '100%',
          height: height || 'auto',
          objectFit: objectFit as React.CSSProperties['objectFit'],
          ...field.style,
        }}
      />
    );
  }
);

export default ImageField;

