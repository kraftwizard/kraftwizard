import type { FieldDefinition, MatrixItem } from '@kraftwizard/forms-core';
import { formatDatePattern, parseLocalDateTime, t, tableTotal, type TableColumn } from '@kraftwizard/forms-core';
import { htmlToText } from './internal/html';
import { displayNumber } from './internal/OutputValue';

/** Plain-text renderings for PDF and CSV export. */
// Dates and numbers are written in the form's locale (`locale`), not the
// machine's: an export made on a US laptop of a French form printed "1,234.5".
export const FORMATTERS: Record<string, (value: unknown, field: FieldDefinition, locale?: string) => string> = {
  date: (v, f) => formatDatePattern(v, f.props?.dateFormat as string | undefined),
  datetime: (v, _f, locale) => {
    const d = parseLocalDateTime(v);
    if (!d) return '';
    try {
      return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
    } catch {
      return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
    }
  },
  dateRange: (v, f) => {
    const r = (v ?? {}) as { start?: string; end?: string };
    const fmt = (d?: string) => (d ? formatDatePattern(d, f.props?.dateFormat as string | undefined) : '');
    return r.start || r.end ? `${fmt(r.start)} – ${fmt(r.end)}` : '';
  },
  number: (v, f, locale) => {
    if (typeof v !== 'number') return '';
    if (f.props?.decimals !== undefined || f.props?.unit) {
      return `${f.props?.decimals === undefined ? new Intl.NumberFormat(locale, { maximumFractionDigits: 20 }).format(v) : displayNumber(v, f.props.decimals, locale)}${f.props?.unit ? ` ${String(f.props.unit)}` : ''}`;
    }
    try {
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 20 }).format(v);
    } catch {
      return String(v);
    }
  },
  numberFormat: (v, f, locale) => {
    if (typeof v !== 'number') return '';
    const p = f.props ?? {};
    const lang = (p.locale as string | undefined) ?? locale;
    try {
      if (p.format === 'currency') return new Intl.NumberFormat(lang, { style: 'currency', currency: (p.currency as string) || 'USD' }).format(v);
      if (p.format === 'percentage') return new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: Number(p.decimalPlaces ?? 2) }).format(v);
      return new Intl.NumberFormat(lang, { maximumFractionDigits: Number(p.decimalPlaces ?? 2) }).format(v);
    } catch {
      return String(v);
    }
  },
  // Rows and answers by their labels: the keys (`q1: opt2`) were printed.
  matrix: (v, f) => {
    if (!v || typeof v !== 'object') return '';
    const labels = (items: unknown) =>
      new Map(
        (Array.isArray(items) ? items : []).map((item) =>
          typeof item === 'string' ? [item, item] : [String((item as MatrixItem).value), String((item as MatrixItem).label ?? (item as MatrixItem).value)]
        )
      );
    const rows = labels(f.props?.rows);
    const columns = labels(f.props?.columns);
    const answer = (c: unknown) => columns.get(String(c)) ?? String(c);
    return Object.entries(v as Record<string, unknown>)
      .filter(([, cell]) => cell !== null && cell !== '' && !(Array.isArray(cell) && !cell.length))
      .map(([row, cell]) => `${rows.get(row) ?? row}: ${Array.isArray(cell) ? cell.map(answer).join(', ') : answer(cell)}`)
      .join('; ');
  },
  table: (v, f, locale) => {
    if (!Array.isArray(v)) return '';
    const columns = (Array.isArray(f.props?.columns) ? f.props.columns : []) as TableColumn[];
    const blank = (c: unknown) => c === '' || c === null || c === undefined;
    // A worksheet reads by its columns, with its totals: values alone are
    // numbers nobody can place.
    if (Array.isArray(f.props?.fixedRows) || columns.some((col) => col.kind)) {
      const cell = (value: unknown, col: TableColumn) => `${col.header}: ${displayNumber(value, col.decimals, locale)}${col.unit ? ` ${col.unit}` : ''}`;
      const rows = (v as Array<Record<string, unknown>>).map((row) => columns.filter((col) => !blank(row[col.id])).map((col) => cell(row[col.id], col)).join(', '));
      const total = (col: TableColumn) => (col.total === 'count' ? `${col.header}: ${tableTotal(v, col)}` : cell(tableTotal(v, col), col));
      const totals = columns.filter((col) => col.total && tableTotal(v, col) !== null).map(total);
      return [...rows, ...(totals.length ? [`${t('ui.total', undefined, locale)}: ${totals.join(', ')}`] : [])].join(' | ');
    }
    return v
      .map((row) => Object.values(row as Record<string, unknown>).filter((c) => !blank(c)).join(', '))
      .filter(Boolean)
      .join(' | ');
  },
  repeater: (v) =>
    Array.isArray(v)
      ? v
          .map((item) => Object.values(item as Record<string, unknown>).filter((c) => c !== '' && c !== null && c !== undefined).join(', '))
          .filter(Boolean)
          .join(' | ')
      : '',
  richtext: (v) => (typeof v === 'string' ? htmlToText(v) : ''),
  rating: (v, f) => (typeof v === 'number' ? `${v} / ${f.props?.max ?? 5}` : ''),
  color: (v) => (typeof v === 'string' ? v : ''),
  googleMap: (v, _f, locale) => {
    const point = v as { lat?: unknown; lng?: unknown } | null;
    if (!point || typeof point.lat !== 'number' || typeof point.lng !== 'number') return '';
    const n = (x: number) => {
      try {
        return new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(x);
      } catch {
        return String(x);
      }
    };
    return `${n(point.lat)}, ${n(point.lng)}`;
  },
};
