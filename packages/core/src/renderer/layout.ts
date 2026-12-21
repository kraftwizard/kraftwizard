import type React from 'react';
import type { FieldDefinition } from '../types/schema';
import { isSafeStyleValue } from '../security/style';

/**
 * Row/column layout helpers.
 *
 * This logic was previously copy-pasted into five places — the core renderer,
 * the builder's Canvas and PreviewPanel, the PDF exporter, and the demo's
 * examples page. It lives here so every surface groups and sizes fields
 * identically. Do not re-implement it.
 */

/** Number of columns in the layout grid. */
export const GRID_COLUMNS = 12;

/**
 * Group a flat field list into rows.
 *
 * Two ways a field ends up beside another:
 *
 * 1. **By width.** Consecutive fields pack into the same row while their column
 *    spans still fit the 12-column grid. Setting two fields to "Half" puts them
 *    side by side, which is what someone reaching for a width control expects.
 * 2. **By explicit row.** `props.row` pins a field to a numbered row, which is
 *    what the schema format has always supported and what hand-written schemas
 *    use. It overrides the flow and interrupts it.
 *
 * A field that has not asked for a narrower width spans the full grid and
 * therefore still gets a row to itself — so this is backwards compatible with
 * every schema written before flowing existed.
 *
 * An explicit row number is a position, and fields without one take the
 * positions left over, in order. Both kinds used to be numbered in one map
 * from 0, so the first unrowed field after `row: 0` fields *replaced* their
 * row — the bundled Contact form lost First and Last name that way and could
 * never be submitted. Explicit rows are now collected first and implicit rows
 * skip their numbers, so no row is ever overwritten.
 */
export function groupFieldsByRow(fields: FieldDefinition[]): FieldDefinition[][] {
  const explicitRows = new Set<number>();
  for (const field of fields) {
    const explicit = explicitRowOf(field);
    if (explicit !== undefined) explicitRows.add(explicit);
  }

  const rows = new Map<number, FieldDefinition[]>();
  let nextImplicitRow = 0;
  const claimImplicitRow = (): number => {
    while (explicitRows.has(nextImplicitRow)) nextImplicitRow++;
    return nextImplicitRow++;
  };

  // The row currently accepting more fields, and how much of the grid is left
  // in it. `null` means the last field filled its row.
  let openRow: number | null = null;
  let remaining = 0;

  for (const field of fields) {
    const explicit = explicitRowOf(field);

    if (explicit !== undefined) {
      if (!rows.has(explicit)) rows.set(explicit, []);
      rows.get(explicit)!.push(field);
      // An explicitly placed field is not part of the flow, and anything after
      // it starts a fresh row rather than silently joining an earlier one.
      openRow = null;
      continue;
    }

    const span = getColumnSpan(field);

    if (openRow !== null && span <= remaining) {
      rows.get(openRow)!.push(field);
      remaining -= span;
      if (remaining === 0) openRow = null;
      continue;
    }

    const rowNum = claimImplicitRow();
    rows.set(rowNum, [field]);
    remaining = GRID_COLUMNS - span;
    openRow = remaining > 0 ? rowNum : null;
  }

  return Array.from(rows.entries())
    .sort(([a], [b]) => a - b)
    .map(([, rowFields]) => rowFields);
}

/**
 * The row a field pinned itself to, if any. Only a finite number names a
 * position: `NaN` compares unequal to everything, so it cannot be sorted.
 */
function explicitRowOf(field: FieldDefinition): number | undefined {
  const row = field.props?.row;
  return typeof row === 'number' && Number.isFinite(row) ? row : undefined;
}

/**
 * True when a row must lay its children out horizontally.
 *
 * That is the case whenever the row holds more than one field, when a field
 * asked for an explicit row, or when a lone field asked to be narrower than the
 * full grid — a single half-width field should render at half width, not
 * stretch because it happens to be alone.
 */
export function isExplicitRow(row: FieldDefinition[]): boolean {
  if (row.length > 1) return true;
  return row.some(
    (field) => explicitRowOf(field) !== undefined || getColumnSpan(field) < GRID_COLUMNS
  );
}

/** A field's column span, clamped to the grid. Defaults to full width. */
export function getColumnSpan(field: FieldDefinition): number {
  const raw = field.props?.columnSpan;
  if (typeof raw !== 'number' || Number.isNaN(raw)) return GRID_COLUMNS;
  return Math.min(Math.max(Math.round(raw), 1), GRID_COLUMNS);
}

/** CSS width for a field, as a percentage of its row. */
export function getFieldWidth(field: FieldDefinition): string {
  const span = getColumnSpan(field);
  return span === GRID_COLUMNS ? '100%' : `${(span / GRID_COLUMNS) * 100}%`;
}

/**
 * Inline style for a field's wrapper element within a row.
 *
 * Explicit rows lay out as a 12-column **grid**, not flex. Flex cannot express
 * "half width" once a gap exists: two items at `flex: 0 0 50%` plus a 1rem gap
 * total more than 100%, so they wrap onto separate lines and the field that was
 * set to Half renders full width on its own row — which looked exactly like the
 * width control doing nothing. Grid subtracts the gap from the tracks for you.
 *
 * Stacked (implicit) rows always render full width.
 *
 * The span goes through `--kwf-cell-span`, which the components' stylesheet
 * sets to the full grid when the row is narrow (a phone, a sidebar), so
 * fields side by side on a desktop stack there instead of squeezing. With no
 * stylesheet the variable is unset and the span applies as before.
 */
export function getFieldWidthStyle(
  field: FieldDefinition,
  explicitRow: boolean
): React.CSSProperties {
  const spacing = getFieldSpacingStyle(field);
  if (!explicitRow) return { width: '100%', ...spacing };
  return { gridColumn: `span var(--kwf-cell-span, ${getColumnSpan(field)})`, ...spacing };
}

const MARGIN_KEYS = ['marginTop', 'marginRight', 'marginBottom', 'marginLeft'] as const;

/**
 * Per-field margins from the designer's Style tab.
 *
 * These were applied by the builder canvas alone, so the canvas showed the
 * spacing and the published form ignored it. They now live with the rest of
 * the layout, on the cell every renderer draws around a field.
 */
export function getFieldSpacingStyle(field: FieldDefinition): React.CSSProperties {
  const style: Record<string, string> = {};
  for (const key of MARGIN_KEYS) {
    const value = field.props?.[key];
    if (typeof value === 'number') style[key] = `${value}px`;
    else if (typeof value === 'string' && value.trim()) style[key] = /^\d+(\.\d+)?$/.test(value) ? `${value}px` : value;
  }
  return style as React.CSSProperties;
}

/** Style for a row container. Explicit rows are a 12-column grid. */
export function getRowStyle(explicitRow: boolean): React.CSSProperties {
  if (!explicitRow) return { display: 'block' };
  return {
    display: 'grid',
    gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
    gap: '1rem',
    alignItems: 'start',
  };
}

/**
 * Per-field colour overrides from the designer's Style tab.
 *
 * These are applied as the theme's own custom properties rather than as
 * `color` / `background` directly. Setting `--kwf-text` on the wrapper means the
 * label, the input text, the helper text and any nested control all follow,
 * because every base rule already resolves through those tokens — whereas a
 * plain `color` on the wrapper would be overridden by `.kwf-input`'s own
 * `text-kwf-text` and silently do nothing to the field the author was looking at.
 *
 * `props.color` and `props.backgroundColor` were written by the Style tab and
 * read by nothing before this.
 */
export function getFieldStyleOverrides(field: FieldDefinition): React.CSSProperties {
  const color = field.props?.color;
  const backgroundColor = field.props?.backgroundColor;
  const overrides: Record<string, string> = {};

  // Colours only: a `url(…)` here would load from the schema's choice of host.
  if (typeof color === 'string' && color.trim() && isSafeStyleValue(color)) {
    overrides['--kwf-text'] = color;
  }
  if (typeof backgroundColor === 'string' && backgroundColor.trim() && isSafeStyleValue(backgroundColor)) {
    overrides['--kwf-background'] = backgroundColor;
  }

  return overrides as React.CSSProperties;
}
