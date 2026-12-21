import { describe, it, expect } from 'vitest';
import {
  GRID_COLUMNS,
  groupFieldsByRow,
  isExplicitRow,
  getColumnSpan,
  getFieldWidth,
  getFieldWidthStyle,
  getRowStyle,
  getFieldStyleOverrides,
} from './layout';
import type { FieldDefinition } from '../types/schema';

/**
 * These helpers are shared by the runtime renderer, the builder canvas, the
 * preview and the PDF exporter. The logic was copy-pasted into all four before
 * it was extracted, and the four copies had drifted — so the property worth
 * protecting is that there is exactly one answer to "where does this field go".
 */

const field = (id: string, props: Record<string, unknown> = {}): FieldDefinition => ({
  id,
  type: 'text',
  props,
});

describe('groupFieldsByRow', () => {
  it('gives each field its own row by default', () => {
    const rows = groupFieldsByRow([field('a'), field('b'), field('c')]);
    expect(rows.map((r) => r.map((f) => f.id))).toEqual([['a'], ['b'], ['c']]);
  });

  it('puts fields sharing props.row side by side', () => {
    const rows = groupFieldsByRow([
      field('a', { row: 0 }),
      field('b', { row: 0 }),
      field('c', { row: 1 }),
    ]);
    expect(rows.map((r) => r.map((f) => f.id))).toEqual([['a', 'b'], ['c']]);
  });

  it('preserves document order when explicit and implicit rows are mixed', () => {
    const rows = groupFieldsByRow([field('a'), field('b', { row: 5 }), field('c')]);
    // 'a' takes implicit row 0, 'c' takes implicit row 1, and the explicit
    // row 5 sorts last.
    expect(rows.map((r) => r.map((f) => f.id))).toEqual([['a'], ['c'], ['b']]);
  });

  it('handles an empty list', () => {
    expect(groupFieldsByRow([])).toEqual([]);
  });
});

describe('explicit rows beside unrowed fields', () => {
  // Implicit rows were numbered from 0 in the same map as explicit `row`
  // values, and a new implicit row replaced whatever bucket held its number.
  // The bundled Contact form — First/Last name on `row: 0`, then Email —
  // rendered without either name field and could never be submitted. The old
  // tests only mixed high explicit rows (5, 9) with implicit ones, so the
  // collision never came up.
  const ids = (rows: FieldDefinition[][]) => rows.map((r) => r.map((f) => f.id));

  it('keeps fields on row 0 when unrowed fields follow', () => {
    const rows = groupFieldsByRow([
      field('first', { row: 0, columnSpan: 6 }),
      field('last', { row: 0, columnSpan: 6 }),
      field('email'),
      field('phone'),
    ]);
    expect(ids(rows)).toEqual([['first', 'last'], ['email'], ['phone']]);
  });

  it('keeps a field on row 1 when unrowed fields would number past it', () => {
    const rows = groupFieldsByRow([field('a', { row: 1 }), field('b'), field('c')]);
    // Row 1 is the second row; the unrowed fields take the rows around it.
    expect(ids(rows)).toEqual([['b'], ['a'], ['c']]);
  });

  it('does not merge an unrowed field into an explicit row', () => {
    const rows = groupFieldsByRow([field('a'), field('b', { row: 0 })]);
    expect(ids(rows)).toEqual([['b'], ['a']]);
  });

  it('treats a row that is not a finite number as unset', () => {
    // NaN sorts inconsistently, so it cannot name a position.
    const rows = groupFieldsByRow([field('a', { row: NaN }), field('b')]);
    expect(ids(rows)).toEqual([['a'], ['b']]);
  });

  it('places every field exactly once, however rows and widths are mixed', () => {
    // Every arrangement of up to four fields, each unrowed or on row 0–2, at
    // full or half width.
    type Placement = { row?: number; columnSpan: number };
    const choices: Placement[] = [undefined, 0, 1, 2].flatMap((row) =>
      [12, 6].map((columnSpan) => (row === undefined ? { columnSpan } : { row, columnSpan }))
    );
    const arrangements = (n: number): Placement[][] =>
      n === 0 ? [[]] : arrangements(n - 1).flatMap((rest) => choices.map((c) => [...rest, c]));

    for (let n = 1; n <= 4; n++) {
      for (const arrangement of arrangements(n)) {
        const fields = arrangement.map((props, i) => field(`f${i}`, props));
        const placed = groupFieldsByRow(fields).flat().map((f) => f.id);
        expect(placed.sort(), JSON.stringify(arrangement)).toEqual(fields.map((f) => f.id));
      }
    }
  });
});

describe('flowing by width', () => {
  // Setting two fields to "Half" is the obvious way to ask for two columns.
  // Before this, width alone did nothing: a user had to *also* discover the
  // numeric `row` field and give both fields the same number, and until they
  // did, changing the width appeared to have no effect at all.

  it('packs two half-width fields into one row', () => {
    const rows = groupFieldsByRow([
      field('a', { columnSpan: 6 }),
      field('b', { columnSpan: 6 }),
    ]);
    expect(rows.map((r) => r.map((f) => f.id))).toEqual([['a', 'b']]);
  });

  it('packs three thirds, then starts a new row', () => {
    const rows = groupFieldsByRow([
      field('a', { columnSpan: 4 }),
      field('b', { columnSpan: 4 }),
      field('c', { columnSpan: 4 }),
      field('d', { columnSpan: 4 }),
    ]);
    expect(rows.map((r) => r.map((f) => f.id))).toEqual([['a', 'b', 'c'], ['d']]);
  });

  it('starts a new row when the next field does not fit', () => {
    const rows = groupFieldsByRow([
      field('a', { columnSpan: 8 }),
      field('b', { columnSpan: 6 }),
    ]);
    expect(rows.map((r) => r.map((f) => f.id))).toEqual([['a'], ['b']]);
  });

  it('fills the remainder with a field that does fit', () => {
    const rows = groupFieldsByRow([
      field('a', { columnSpan: 8 }),
      field('b', { columnSpan: 4 }),
      field('c', { columnSpan: 12 }),
    ]);
    expect(rows.map((r) => r.map((f) => f.id))).toEqual([['a', 'b'], ['c']]);
  });

  it('gives a full-width field its own row, as before', () => {
    const rows = groupFieldsByRow([field('a'), field('b'), field('c')]);
    expect(rows).toHaveLength(3);
  });

  it('does not let a full-width field join an open row', () => {
    const rows = groupFieldsByRow([field('a', { columnSpan: 6 }), field('b')]);
    expect(rows.map((r) => r.map((f) => f.id))).toEqual([['a'], ['b']]);
  });

  it('an explicit row interrupts the flow rather than absorbing what follows', () => {
    const rows = groupFieldsByRow([
      field('a', { columnSpan: 6 }),
      field('b', { row: 9, columnSpan: 6 }),
      field('c', { columnSpan: 6 }),
    ]);
    // 'c' must not join 'a' across the explicit placement.
    expect(rows.map((r) => r.map((f) => f.id))).toEqual([['a'], ['c'], ['b']]);
  });
});

describe('isExplicitRow', () => {
  it('is true when any member asked for a row', () => {
    expect(isExplicitRow([field('a'), field('b', { row: 2 })])).toBe(true);
  });

  it('is false for a lone full-width field', () => {
    expect(isExplicitRow([field('a')])).toBe(false);
  });

  it('is true for any row holding more than one field', () => {
    expect(isExplicitRow([field('a', { columnSpan: 6 }), field('b', { columnSpan: 6 })])).toBe(true);
  });

  it('is true for a lone field that asked to be narrow', () => {
    // Otherwise a single half-width field stretches to full width just because
    // nothing happens to sit beside it.
    expect(isExplicitRow([field('a', { columnSpan: 6 })])).toBe(true);
  });
});

describe('getColumnSpan', () => {
  it('defaults to the full grid', () => {
    expect(getColumnSpan(field('a'))).toBe(GRID_COLUMNS);
  });

  it('clamps out-of-range values instead of producing a broken width', () => {
    expect(getColumnSpan(field('a', { columnSpan: 0 }))).toBe(1);
    expect(getColumnSpan(field('a', { columnSpan: -4 }))).toBe(1);
    expect(getColumnSpan(field('a', { columnSpan: 99 }))).toBe(GRID_COLUMNS);
  });

  it('rounds a fractional span', () => {
    expect(getColumnSpan(field('a', { columnSpan: 6.4 }))).toBe(6);
  });

  it('ignores a non-numeric span', () => {
    expect(getColumnSpan(field('a', { columnSpan: 'half' }))).toBe(GRID_COLUMNS);
    expect(getColumnSpan(field('a', { columnSpan: NaN }))).toBe(GRID_COLUMNS);
  });
});

describe('getFieldWidth', () => {
  it('is 100% at full span', () => {
    expect(getFieldWidth(field('a', { columnSpan: 12 }))).toBe('100%');
  });

  it('is a percentage of the 12-column grid otherwise', () => {
    expect(getFieldWidth(field('a', { columnSpan: 6 }))).toBe('50%');
    expect(getFieldWidth(field('a', { columnSpan: 3 }))).toBe('25%');
  });
});

describe('getFieldWidthStyle', () => {
  it('forces full width in a stacked row regardless of span', () => {
    expect(getFieldWidthStyle(field('a', { columnSpan: 4 }), false)).toEqual({ width: '100%' });
  });

  it('spans grid columns in an explicit row', () => {
    // Grid, not flex percentages: two items at `flex: 0 0 50%` plus a 1rem gap
    // total more than 100% and wrap, so a field set to Half rendered full width
    // on a row of its own — indistinguishable from the control doing nothing.
    expect(getFieldWidthStyle(field('a', { columnSpan: 6 }), true)).toEqual({
      gridColumn: 'span var(--kwf-cell-span, 6)',
    });
  });

  it('lets a stylesheet stack the cell where the row is narrow, and keeps its span without one', () => {
    // The components' stylesheet sets --kwf-cell-span to 12 in a narrow row;
    // with it unset, the fallback is the field's own span.
    expect(getFieldWidthStyle(field('a', { columnSpan: 4 }), true).gridColumn).toBe('span var(--kwf-cell-span, 4)');
  });

  it('spans the whole grid at full width', () => {
    expect(getFieldWidthStyle(field('a', { columnSpan: 12 }), true)).toEqual({
      gridColumn: 'span var(--kwf-cell-span, 12)',
    });
  });
});

describe('getRowStyle', () => {
  it('stacks an implicit row', () => {
    expect(getRowStyle(false)).toEqual({ display: 'block' });
  });

  it('lays an explicit row out as a 12-column grid with a gap', () => {
    const style = getRowStyle(true);
    expect(style.display).toBe('grid');
    expect(style.gridTemplateColumns).toBe('repeat(12, minmax(0, 1fr))');
    expect(style.gap).toBe('1rem');
    // Fields of different heights should top-align rather than stretch.
    expect(style.alignItems).toBe('start');
  });
});

describe('getFieldStyleOverrides', () => {
  // Emitted as theme tokens, not as `color` / `background`, so the label, the
  // control and any nested field follow.

  it('is empty when nothing was set — no wrapper element gets rendered', () => {
    expect(getFieldStyleOverrides(field('a'))).toEqual({});
  });

  it('maps colour onto --kwf-text', () => {
    expect(getFieldStyleOverrides(field('a', { color: '#dc2626' }))).toEqual({
      '--kwf-text': '#dc2626',
    });
  });

  it('maps background onto --kwf-background', () => {
    expect(getFieldStyleOverrides(field('a', { backgroundColor: '#fef2f2' }))).toEqual({
      '--kwf-background': '#fef2f2',
    });
  });

  it('ignores blank and non-string values', () => {
    expect(getFieldStyleOverrides(field('a', { color: '   ', backgroundColor: 42 }))).toEqual({});
  });
});
