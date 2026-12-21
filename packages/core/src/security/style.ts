import type React from 'react';

/**
 * What a schema may set in `style` and `className`.
 *
 * Schemas are data — loaded from a server, saved by a designer, pasted in —
 * and the rest of the library treats them as untrusted. `style` and
 * `className` were applied verbatim, so a schema could draw a full-page box
 * over the host page (`position: fixed; inset: 0; z-index: …`), load a
 * tracker (`background-image: url(…)`), or reach the same effect through the
 * utility classes the stylesheet ships (`fixed inset-0 z-50`).
 *
 * By default a field keeps the sizing, spacing, colour, type and flex/grid
 * properties layouts need, and loses positioning and anything that loads a
 * resource. A host that writes its own schemas can pass `trustSchemaStyles`
 * to `KraftFormProvider` to apply them as they are.
 */

const SIDES = ['', 'Top', 'Right', 'Bottom', 'Left', 'Inline', 'InlineStart', 'InlineEnd', 'Block', 'BlockStart', 'BlockEnd'];

const ALLOWED_PROPERTIES = new Set([
  'width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight', 'aspectRatio', 'boxSizing',
  ...SIDES.map((side) => `margin${side}`),
  ...SIDES.map((side) => `padding${side}`),
  'color', 'backgroundColor', 'opacity', 'visibility',
  'border', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft', 'borderColor', 'borderWidth',
  'borderStyle', 'borderRadius',
  'fontSize', 'fontWeight', 'fontStyle', 'fontFamily', 'lineHeight', 'letterSpacing', 'textAlign',
  'textTransform', 'textDecoration', 'whiteSpace', 'wordBreak', 'overflowWrap', 'verticalAlign',
  'display', 'overflow', 'overflowX', 'overflowY',
  'gap', 'rowGap', 'columnGap', 'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'flexDirection',
  'flexWrap', 'alignItems', 'alignSelf', 'alignContent', 'justifyContent', 'justifySelf',
  'justifyItems', 'order', 'gridColumn', 'gridRow', 'gridTemplateColumns', 'gridTemplateRows',
]);

/** Values that load something, run something, or break out of the declaration. */
const UNSAFE_VALUE = /url\s*\(|image-set|image\s*\(|expression\s*\(|javascript:|@import|[;{}<>\\]/i;

/** A value a schema may give a CSS property, token or not. */
export function isSafeStyleValue(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'string' && !UNSAFE_VALUE.test(value);
}

/**
 * The part of a schema's `style` that stays inside the field. Theme tokens
 * (`--kwf-*`) are kept; a negative margin, which can drag the field over the
 * page around it, is not.
 */
export function safeSchemaStyle(style: unknown): React.CSSProperties | undefined {
  if (!style || typeof style !== 'object' || Array.isArray(style)) return undefined;
  const kept: Record<string, string | number> = {};
  for (const [property, value] of Object.entries(style as Record<string, unknown>)) {
    if (!(ALLOWED_PROPERTIES.has(property) || property.startsWith('--kwf-'))) continue;
    if (!isSafeStyleValue(value)) continue;
    if (property.startsWith('margin') && /(^|\s)-/.test(String(value))) continue;
    kept[property] = value as string | number;
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
}

/** Utilities that take an element out of flow or stack it over the page. */
const POSITIONING_CLASS =
  /^(fixed|absolute|sticky|inset(-.*)?|top-.*|right-.*|bottom-.*|left-.*|start-.*|end-.*|z-.*|translate-.*|scale-.*|transform.*|pointer-events-.*|kwf-modal-overlay)$/;

/**
 * A schema's class list without positioning utilities, variants of them
 * (`md:fixed`, `!absolute`) or arbitrary values (`[position:fixed]`).
 */
export function safeSchemaClassName(className: unknown): string | undefined {
  if (typeof className !== 'string') return undefined;
  const kept = className.split(/\s+/).filter((token) => {
    if (!token || token.includes('[')) return false;
    const base = token.slice(token.lastIndexOf(':') + 1).replace(/^[!-]+/, '');
    return !POSITIONING_CLASS.test(base);
  });
  return kept.length > 0 ? kept.join(' ') : undefined;
}
