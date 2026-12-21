/**
 * PDF export.
 *
 * Draws a printable facsimile of the form: labels, framed controls, grouped
 * sections and matrix grids, laid out on the same 12-column model the renderer
 * uses so a half-width field is half width on paper too.
 *
 * Text stays real text (jsPDF vector output, not a screenshot), so the result
 * is selectable, searchable and small — which is what makes it usable as a
 * filed record. Nothing here touches the DOM, so it also runs server-side.
 *
 * ### Units
 *
 * The document is created with `unit: 'mm'`, so **every coordinate in this file
 * is millimetres**. Font sizes are points, which is a different unit — convert
 * with `ptToMm` rather than using a font size as a distance. Mixing the two is
 * what previously drew each control box ~11mm above where it belonged, on top
 * of its own label.
 */
// The named export: under Node's ESM, jsPDF's CommonJS build makes the
// default import the module object, so exporting server-side failed with
// "jsPDF is not a constructor".
import { jsPDF } from 'jspdf';
import type { FormSchema, FieldDefinition } from '@kraftwizard/forms-core';
import { groupFieldsByRow, isExplicitRow, getColumnSpan, componentRegistry, getFieldKey, tableHeaderRows, tableRows, tableTotal, type TableColumn } from '@kraftwizard/forms-core';

/** A TrueType font to draw the PDF's text with. */
export interface PDFFont {
  /** Name to register it under, e.g. `'NotoSans'`. */
  family: string;
  /** The regular weight: a `.ttf` file, base64-encoded. */
  normal: string;
  /** The bold weight, likewise. Without it bold text uses the regular weight. */
  bold?: string;
}

export interface PDFExportConfig {
  /** Form title to display on PDF */
  title?: string;
  /** Include form description */
  includeDescription?: boolean;
  /** Page orientation */
  orientation?: 'portrait' | 'landscape';
  /** Paper size */
  format?: 'a4' | 'letter' | [number, number];
  /** Font size for field labels */
  labelFontSize?: number;
  /** Font size for field values */
  valueFontSize?: number;
  /** Margin in mm */
  margin?: number;
  /** Draw "Page n of m" in the footer. Defaults to true. */
  pageNumbers?: boolean;
  /**
   * A font for text Helvetica cannot draw. jsPDF's built-in Helvetica covers
   * Windows-1252 only, so Hindi, Chinese, Arabic, Cyrillic or Greek labels
   * need one (a Noto Sans for the form's scripts, say). With it, text is drawn
   * as written; without it, a character outside Windows-1252 becomes a
   * stand-in where there is one (`≤` → `<=`), else `?`.
   */
  font?: PDFFont;
  /**
   * Values to print in the controls, keyed by field name — what was entered
   * in a preview, say. Without them each field shows its default value.
   */
  values?: Record<string, unknown>;
  /**
   * Which way the form reads; defaults to the schema's `settings.direction`. Right to
   * left mirrors the page as the live form is mirrored: text set from the
   * right margin, the first field of a row on the right, a tick box to the
   * right of its label. Hebrew or Arabic text also needs a `font` that has it.
   */
  direction?: 'ltr' | 'rtl';
  /**
   * Text for a signature's box, keyed by the signature field's name: who
   * approved the record and when, worded as you want it. Printed only where
   * the signature has no picture; without an entry the box stays empty.
   */
  approvals?: Record<string, string>;
}

type Optional = 'title' | 'format' | 'font' | 'values' | 'direction' | 'approvals';
type ResolvedPDFConfig = Required<Omit<PDFExportConfig, Optional>> & Pick<PDFExportConfig, Optional>;

const DEFAULT_CONFIG: Required<Omit<PDFExportConfig, Optional>> = {
  includeDescription: true,
  orientation: 'portrait',
  labelFontSize: 9,
  valueFontSize: 9,
  margin: 16,
  pageNumbers: true,
};

// ---------------------------------------------------------------------------
// Units and metrics
// ---------------------------------------------------------------------------

const PT_TO_MM = 25.4 / 72;
const ptToMm = (pt: number) => pt * PT_TO_MM;
/** Baseline-to-baseline distance for a font size. */
const lineHeight = (pt: number) => ptToMm(pt) * 1.15;

/** Height of a single-line control, sized like a real 32px input. */
const INPUT_H = 7;
/** Gap between a label and its control. */
const LABEL_GAP = 1.2;
/** Gap below a finished field before the next one. */
const FIELD_GAP = 4;
/** Inner left padding inside a control frame. */
const PAD_X = 2.2;
/** Height of one option row in a radio / checkbox group. */
const OPTION_H = 5;
/** Height of one row in a matrix or table grid. */
const CELL_H = 7;

const INK = { r: 24, g: 24, b: 27 };
const MUTED = { r: 113, g: 113, b: 122 };
const PLACEHOLDER = { r: 161, g: 161, b: 170 };
const BORDER = { r: 212, g: 212, b: 216 };
const FILL = { r: 250, g: 250, b: 250 };
const ACCENT = { r: 124, g: 90, b: 255 };

const setText = (doc: jsPDF, c: typeof INK) => doc.setTextColor(c.r, c.g, c.b);

/* eslint-disable no-control-regex --
   Matching control characters is the entire point: they corrupt the PDF
   content stream and must be stripped before drawing. */
/** Drawn as shapes, whatever the font: see `setDirection`. */
const MARKS = /[☐☒✓]/g;
/** C0 and C1 control characters. */
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;
/**
 * Anything outside Windows-1252, which is what jsPDF's built-in fonts draw:
 * Latin-1 plus € ‚ ƒ „ … † ‡ ˆ ‰ Š ‹ Œ Ž ‘ ’ “ ” • – — ˜ ™ š › œ ž Ÿ, which
 * jsPDF maps to their single-byte codes. Only Latin-1 was let through, so
 * "€ 5" printed as "? 5".
 */
const BEYOND_WINANSI =
  /[^\u0000-\u00FF\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178\u2610\u2612\u2713]/g;
/* eslint-enable no-control-regex */

/**
 * Characters that appear routinely in form copy and have a faithful Latin-1
 * stand-in. Without this a password placeholder came out as `????????` and a
 * superscripted dilution as `10?¹`, which reads as data corruption.
 */
const TRANSLITERATE: Array<[RegExp, string]> = [
  [/[∙●]/g, '•'],
  [/‛/g, '‘'],
  [/−/g, '-'],
  [/⁰/g, '0'],
  // ¹ ² ³ are in Windows-1252 but ⁴–⁹ are not: all as digits, so an
  // exponent reads the same whichever digits it has.
  [/¹/g, '1'],
  [/²/g, '2'],
  [/³/g, '3'],
  [/⁴/g, '4'],
  [/⁵/g, '5'],
  [/⁶/g, '6'],
  [/⁷/g, '7'],
  [/⁸/g, '8'],
  [/⁹/g, '9'],
  [/⁻/g, '-'],
  // A bare 'S' turned "ΣC / ΣV" into "SC / SV", which reads as two variables
  // rather than a summation.
  [/Σ|∑/g, 'Sum '],
  [/μ/g, 'µ'],
  [/≤/g, '<='],
  [/≥/g, '>='],
  [/→/g, '->'],
];

/**
 * The export being drawn: its font, whether that font draws any character,
 * and the values to print. Set for the length of one `exportFormToPDF` call,
 * which runs synchronously.
 */
const current: { family: string; unicode: boolean; rtl: boolean; locale?: string; values?: Record<string, unknown> } = {
  family: 'helvetica',
  unicode: false,
  rtl: false,
};

/**
 * Make text safe to draw.
 *
 * Control characters become spaces — removed, "first line\nsecond line"
 * printed as "first linesecond line". With a font of the integrator's the
 * rest is drawn as written. Helvetica covers Windows-1252, so accented Latin,
 * €, curly quotes and dashes render; anything beyond is transliterated where
 * there is a sensible equivalent and only then falls back to '?', so the loss
 * is both rare and visible.
 */
function cleanText(text: unknown): string {
  if (text === null || text === undefined) return '';
  let out = String(text).replace(CONTROL_CHARS, ' ');
  if (current.unicode) return out.trim();
  for (const [pattern, replacement] of TRANSLITERATE) out = out.replace(pattern, replacement);
  return out.replace(BEYOND_WINANSI, '?').trim();
}

/** As `cleanText`, keeping the line breaks a long answer was typed with. */
const cleanLines = (text: unknown): string =>
  String(text ?? '')
    .split(/\r\n|\r|\n/)
    .map(cleanText)
    .join('\n')
    .replace(/^\n+|\n+$/g, '');

/** What a field holds: the value given for it, else its default. */
function valueOf(field: FieldDefinition): unknown {
  const key = getFieldKey(field);
  return current.values && key in current.values ? current.values[key] : field.defaultValue;
}

/** Strip tags so an HTML field contributes its text rather than its markup. */
const stripTags = (html: unknown) =>
  cleanText(
    String(html ?? '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
  );

const optionsOf = (field: FieldDefinition): Array<{ label: string; value: unknown }> =>
  (field.props?.options as Array<{ label: string; value: unknown }>) ?? [];

const labelOf = (field: FieldDefinition) =>
  cleanText((field.props?.label as string) ?? (field.props?.title as string) ?? '');

/**
 * How a field's control is drawn. Deciding this once, from the registry rather
 * than from a type string, is what stops static content (spacer, HTML, a
 * heading) from being framed as though it were an input.
 */
type Shape =
  | 'input' // a framed single-line box
  | 'textarea' // a framed multi-line box
  | 'options' // radio / checkbox list
  | 'toggle' // a single switch or checkbox
  | 'grid' // matrix / table
  | 'button'
  | 'note' // heading, static text, alert, html — text, no frame
  | 'rule' // divider
  | 'space'; // spacer

function shapeOf(field: FieldDefinition): Shape {
  switch (field.type) {
    case 'textarea':
    case 'richtext':
      return 'textarea';
    case 'radio':
    case 'radioGroup':
    case 'checkboxGroup':
    case 'multiselect':
      return 'options';
    case 'checkbox':
    case 'switch':
    case 'toggle':
      return 'toggle';
    case 'matrix':
    case 'table':
      return 'grid';
    case 'button':
    case 'reset':
      return 'button';
    case 'divider':
      return 'rule';
    case 'spacer':
      return 'space';
    case 'heading':
    case 'header':
    case 'staticText':
    case 'staticContent':
    case 'label':
    case 'alert':
    case 'message':
    case 'html':
    case 'image':
    case 'breadcrumb':
      return 'note';
    default:
      // Anything the registry says holds no value is content, not a control —
      // so a newly added static type never gets framed as an input.
      return componentRegistry.get(field.type)?.isInput === false ? 'note' : 'input';
  }
}

/** The greyed text shown for an empty control, mirroring the live form. */
function placeholderFor(field: FieldDefinition): string {
  const explicit = field.props?.placeholder;
  if (explicit) return cleanText(explicit);
  switch (field.type) {
    case 'select':
    case 'dropdown':
      return 'Choose...';
    case 'date':
    case 'datePicker':
    case 'calendar':
      return 'Select date';
    case 'time':
    case 'timePicker':
      return 'Select time';
    case 'datetime':
      return 'Select date and time';
    case 'file':
    case 'uploader':
      return 'Choose a file';
    default:
      return '';
  }
}

/** The value to print, using the descriptor's own formatter where it has one. */
function displayValue(field: FieldDefinition): string {
  const value = valueOf(field);
  if (value === null || value === undefined || value === '') return '';

  const options = optionsOf(field);
  if (options.length) {
    if (Array.isArray(value)) {
      const labels = value.map((v) => options.find((o) => o.value === v)?.label ?? String(v));
      return cleanText(labels.join(', '));
    }
    const match = options.find((o) => o.value === value);
    if (match) return cleanText(match.label);
  }

  // A long answer keeps its paragraphs; everywhere else a break is a space.
  const clean = shapeOf(field) === 'textarea' ? cleanLines : cleanText;
  const descriptor = componentRegistry.get(field.type);
  // In the form's language: "Yes" and "1,234.5" were English and the machine's.
  if (descriptor?.formatValue) return clean(descriptor.formatValue(value, field, current.locale));
  if (Array.isArray(value)) return cleanText(value.join(', '));
  if (typeof value === 'object') return '';
  return clean(value);
}

// ---------------------------------------------------------------------------
// Measurement — mirrors drawing, so a page break is decided before ink lands
// ---------------------------------------------------------------------------

function labelLinesFor(
  doc: jsPDF,
  field: FieldDefinition,
  width: number,
  cfg: ResolvedPDFConfig
): string[] {
  const shape = shapeOf(field);
  if (shape === 'rule' || shape === 'space' || shape === 'button' || shape === 'note') return [];
  const label = labelOf(field);
  if (!label) return [];
  // A checkbox and a switch label sit beside the control, not above it.
  if (shape === 'toggle') return [];
  const required = field.props?.required ? ' *' : '';
  doc.setFontSize(cfg.labelFontSize);
  doc.setFont(current.family, 'bold');
  return doc.splitTextToSize(label + required, width) as string[];
}

/** A number as the form shows it: to its decimals, or without a double's noise. */
const numberText = (v: unknown, decimals: unknown): string =>
  typeof v !== 'number' || !Number.isFinite(v)
    ? v === true ? 'Yes' : v === null || v === undefined || v === false ? '' : cleanText(v)
    : typeof decimals === 'number' ? v.toLocaleString(current.locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: false }) : String(+v.toPrecision(12));

/**
 * A table as the record prints it: its header rows from `columnGroups`, with
 * each column's unit, its rows (the values entered, else its presets), and
 * the footer's totals.
 */
function tableModel(field: FieldDefinition) {
  const columns = ((field.props?.columns as TableColumn[]) ?? []).filter(Boolean);
  const given = valueOf(field);
  const rows = (Array.isArray(given) && given.length ? given : tableRows(field.props)) as Array<Record<string, unknown>>;
  const layout = tableHeaderRows(field.props?.columnGroups, columns.length);
  const cell = (c: TableColumn, v: unknown) =>
    c.type === 'select' ? cleanText(c.options?.find((o) => o.value === v)?.label ?? v ?? '') : numberText(v, c.decimals);
  return {
    columns,
    levels: layout.rows,
    covered: layout.covered,
    head: columns.map((c) => cleanText(c.unit ? `${c.header} (${c.unit})` : c.header)),
    body: (rows.length ? rows : [{}]).map((row) => columns.map((c) => cell(c, row?.[c.id]))),
    totals: columns.some((c) => c.total) ? columns.map((c) => (c.total ? (c.total === 'count' ? String(tableTotal(rows, c)) : numberText(tableTotal(rows, c), c.decimals)) : '')) : null,
    totalLabel: cleanText(field.props?.totalLabel ?? 'Total'),
  };
}

function gridDimensions(field: FieldDefinition) {
  // A matrix row or column is a label, or `{ value, label }`.
  const labels = (items: unknown) =>
    (Array.isArray(items) ? items : []).map((item) =>
      cleanText(item && typeof item === 'object' ? (item as { label?: unknown }).label : item)
    );
  return { headers: labels(field.props?.columns), rows: labels(field.props?.rows) };
}

const isBoxedNote = (field: FieldDefinition) => field.type === 'alert' || field.type === 'message';

function noteFontSize(field: FieldDefinition, cfg: ResolvedPDFConfig): number {
  if (field.type === 'heading' || field.type === 'header') {
    const level = Number(field.props?.level) || 2;
    return Math.max(cfg.labelFontSize + 5 - level, cfg.labelFontSize);
  }
  return cfg.valueFontSize;
}

function noteText(field: FieldDefinition): string {
  if (field.type === 'html') return stripTags(field.props?.content);
  if (field.type === 'image') return '';
  const content = field.props?.content ?? field.props?.text ?? field.props?.label;
  return cleanText(content);
}

/** Height of a field's control, excluding its label. */
function controlHeight(
  doc: jsPDF,
  field: FieldDefinition,
  width: number,
  cfg: ResolvedPDFConfig
): number {
  switch (shapeOf(field)) {
    case 'space':
      return Math.min(Number(field.props?.height) || 8, 40);
    case 'rule':
      return 2;
    case 'button':
      return INPUT_H + 1;
    case 'toggle':
      return OPTION_H;
    case 'options':
      return Math.max(optionsOf(field).length, 1) * OPTION_H;
    case 'textarea': {
      // As tall as its rows, or as its answer: the PDF is a record, and a
      // long answer was cut off at the box's last row.
      const rows = Math.min(Number(field.props?.rows) || 4, 12);
      const value = displayValue(field);
      doc.setFontSize(cfg.valueFontSize);
      const lines = value ? (doc.splitTextToSize(value, width - PAD_X * 2) as string[]).length : 0;
      return Math.max(rows * lineHeight(cfg.valueFontSize) + 3, lines * lineHeight(cfg.valueFontSize) + 3, INPUT_H * 2);
    }
    case 'grid': {
      if (field.type === 'table') {
        const t = tableModel(field);
        return (t.levels.length + 1 + t.body.length + (t.totals ? 1 : 0)) * CELL_H;
      }
      const { rows } = gridDimensions(field);
      return (rows.length + 1) * CELL_H;
    }
    case 'note': {
      const pt = noteFontSize(field, cfg);
      doc.setFontSize(pt);
      const text = noteText(field);
      if (!text) return 0;
      const lines = doc.splitTextToSize(
        text,
        width - (isBoxedNote(field) ? PAD_X * 4 : 0)
      ) as string[];
      const body = lines.length * lineHeight(pt);
      return isBoxedNote(field) ? body + 4 : body + 1;
    }
    default:
      return signatureImage(field) ? INPUT_H * 3 : INPUT_H;
  }
}

/** A signature's picture, when its value is one: a PNG or JPEG data URL. A URL is never fetched. */
function signatureImage(field: FieldDefinition): string | null {
  const v = valueOf(field);
  return field.type === 'signature' && typeof v === 'string' && /^data:image\/(png|jpe?g);base64,[\w+/=]+$/.test(v) ? v : null;
}

/** Total height a field will occupy, label included. */
function fieldHeight(
  doc: jsPDF,
  field: FieldDefinition,
  width: number,
  cfg: ResolvedPDFConfig
): number {
  const labelLines = labelLinesFor(doc, field, width, cfg);
  const labelH = labelLines.length * lineHeight(cfg.labelFontSize);
  const gap = labelLines.length ? LABEL_GAP : 0;
  return labelH + gap + controlHeight(doc, field, width, cfg) + FIELD_GAP;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

function frame(doc: jsPDF, x: number, y: number, w: number, h: number) {
  doc.setFillColor(FILL.r, FILL.g, FILL.b);
  doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, h, 1.2, 1.2, 'FD');
}

/** Text vertically centred in a control of height `h` starting at `y`. */
/**
 * The tick in a `size`-wide box whose left edge is `x`. A tick is not
 * mirrored right to left, so on a mirrored page it is drawn pre-mirrored
 * within its box and comes out the right way round.
 */
function tick(doc: jsPDF, x: number, top: number, size: number) {
  const at = (dx: number, dy: number): [number, number] => [x + (current.rtl ? 1 - dx : dx) * size, top + dy * size];
  doc.setDrawColor(ACCENT.r, ACCENT.g, ACCENT.b);
  doc.setLineWidth(0.5);
  doc.line(...at(0.235, 0.5), ...at(0.44, 0.765));
  doc.line(...at(0.44, 0.765), ...at(0.765, 0.2));
}

function centredText(doc: jsPDF, text: string, x: number, y: number, h: number, pt: number) {
  doc.text(text, x, y + h / 2 + ptToMm(pt) * 0.36);
}

function drawOptions(
  doc: jsPDF,
  field: FieldDefinition,
  x: number,
  y: number,
  width: number,
  cfg: ResolvedPDFConfig
) {
  const options = optionsOf(field);
  const multi = field.type === 'checkboxGroup' || field.type === 'multiselect';
  const selected = valueOf(field);
  const isSelected = (v: unknown) =>
    Array.isArray(selected) ? selected.includes(v) : selected === v;

  doc.setFontSize(cfg.valueFontSize);
  doc.setFont(current.family, 'normal');

  const list = options.length ? options : [{ label: '', value: undefined }];
  list.forEach((option, index) => {
    const cy = y + index * OPTION_H + OPTION_H / 2;
    doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
    doc.setLineWidth(0.3);

    if (multi) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x, cy - 1.6, 3.2, 3.2, 0.5, 0.5, 'FD');
      if (isSelected(option.value)) tick(doc, x, cy - 1.6, 3.2);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.circle(x + 1.6, cy, 1.6, 'FD');
      if (isSelected(option.value)) {
        doc.setFillColor(ACCENT.r, ACCENT.g, ACCENT.b);
        doc.circle(x + 1.6, cy, 0.9, 'F');
      }
    }

    setText(doc, INK);
    const text = (doc.splitTextToSize(cleanText(option.label), width - 6) as string[])[0] ?? '';
    doc.text(text, x + 5.2, cy + ptToMm(cfg.valueFontSize) * 0.36);
  });
}

/**
 * A field's label, in bold above its control; the y below it. `text`
 * positions by baseline, so the first line sits one ascent below the cursor
 * rather than straddling it.
 */
function drawLabel(doc: jsPDF, lines: string[], x: number, y: number, cfg: ResolvedPDFConfig): number {
  if (!lines.length) return y;
  doc.setFontSize(cfg.labelFontSize);
  doc.setFont(current.family, 'bold');
  setText(doc, INK);
  doc.text(lines, x, y + ptToMm(cfg.labelFontSize) * 0.82);
  return y + lines.length * lineHeight(cfg.labelFontSize) + LABEL_GAP;
}

/** One row of cells, framed, its text centred in each. */
function cellRow(doc: jsPDF, cells: Array<{ text: string; x: number; w: number; h?: number }>, y: number, cfg: ResolvedPDFConfig, head: boolean) {
  doc.setFont(current.family, head ? 'bold' : 'normal');
  doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
  doc.setLineWidth(0.25);
  for (const c of cells) {
    const h = c.h ?? CELL_H;
    if (head) doc.setFillColor(244, 244, 245);
    doc.rect(c.x, y, c.w, h, head ? 'FD' : 'S');
    setText(doc, INK);
    doc.text((doc.splitTextToSize(c.text, c.w - 2) as string[])[0] ?? '', c.x + c.w / 2, y + h / 2 + ptToMm(cfg.valueFontSize) * 0.36, { align: 'center' });
  }
}

/** A table's header rows, its body rows from `from` to `to`, and its totals after the last: what one page holds. */
function drawTable(doc: jsPDF, field: FieldDefinition, x: number, y: number, width: number, cfg: ResolvedPDFConfig, from = 0, to = Infinity): number {
  const t = tableModel(field);
  const w = width / Math.max(t.columns.length, 1);
  doc.setFontSize(Math.max(cfg.valueFontSize - 0.5, 6));
  // Header levels: spans across, skipping columns a header above still runs down over.
  const busy = t.columns.map(() => 0);
  t.levels.forEach((level, depth) => {
    let col = 0;
    cellRow(doc, level.map((g) => {
      while ((busy[col] ?? 0) > depth) col += 1;
      const cell = { text: cleanText(g.header), x: x + col * w, w: g.span * w, h: g.rowSpan * CELL_H };
      for (let i = col; i < col + g.span; i++) busy[i] = depth + g.rowSpan;
      col += g.span;
      return cell;
    }), y + depth * CELL_H, cfg, true);
  });
  let cursor = y + t.levels.length * CELL_H;
  cellRow(doc, t.head.flatMap((text, i) => (t.covered[i] ? [] : [{ text, x: x + i * w, w }])), cursor, cfg, true);
  cursor += CELL_H;
  for (const row of t.body.slice(from, to)) {
    cellRow(doc, row.map((text, i) => ({ text, x: x + i * w, w })), cursor, cfg, false);
    cursor += CELL_H;
  }
  if (t.totals && to >= t.body.length) {
    const first = Math.max(t.totals.findIndex(Boolean), 1);
    cellRow(doc, [{ text: t.totalLabel, x, w: first * w }, ...t.totals.slice(first).map((text, i) => ({ text, x: x + (first + i) * w, w }))], cursor, cfg, true);
    cursor += CELL_H;
  }
  return cursor;
}

/** A table too long for the page: its rows across pages, its headers again at the top of each. */
function drawTableAcross(doc: jsPDF, field: FieldDefinition, x: number, width: number, flow: Flow, cfg: ResolvedPDFConfig) {
  const t = tableModel(field);
  const head = (t.levels.length + 1) * CELL_H;
  const labelLines = labelLinesFor(doc, field, width, cfg);
  ensureSpace(doc, flow, labelLines.length * lineHeight(cfg.labelFontSize) + head + CELL_H * 3, cfg);
  flow.y = drawLabel(doc, labelLines, x, flow.y, cfg);
  for (let i = 0; i < t.body.length; ) {
    const fit = Math.floor((pageBottom(doc, cfg) - flow.y - head - (t.totals ? CELL_H : 0)) / CELL_H);
    if (fit < 1) {
      newPage(doc, flow, cfg);
      continue;
    }
    flow.y = drawTable(doc, field, x, flow.y, width, cfg, i, i + fit);
    i += fit;
    if (i < t.body.length) newPage(doc, flow, cfg);
  }
  flow.y += FIELD_GAP;
}

function drawGrid(
  doc: jsPDF,
  field: FieldDefinition,
  x: number,
  y: number,
  width: number,
  cfg: ResolvedPDFConfig
) {
  if (field.type === 'table') {
    drawTable(doc, field, x, y, width, cfg);
    return;
  }
  const { headers, rows } = gridDimensions(field);
  // The row-label column is wider than the data columns; without it a matrix
  // reads as a floating block of empty boxes.
  const labelW = rows.some(Boolean) ? Math.min(width * 0.34, 52) : 0;
  const dataW = headers.length ? (width - labelW) / headers.length : width - labelW;

  doc.setFontSize(Math.max(cfg.valueFontSize - 0.5, 6));

  doc.setFillColor(244, 244, 245);
  doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
  doc.setLineWidth(0.25);
  doc.rect(x, y, width, CELL_H, 'FD');
  doc.setFont(current.family, 'bold');
  setText(doc, INK);

  headers.forEach((header, index) => {
    const cellX = x + labelW + index * dataW;
    if (index > 0 || labelW) {
      doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
      doc.line(cellX, y, cellX, y + CELL_H * (rows.length + 1));
    }
    const text = (doc.splitTextToSize(header, dataW - 2) as string[])[0] ?? '';
    doc.text(text, cellX + dataW / 2, y + CELL_H / 2 + ptToMm(cfg.valueFontSize) * 0.36, {
      align: 'center',
    });
  });

  doc.setFont(current.family, 'normal');
  // A matrix's answers, by row key: a choice marked in its column, or what was typed.
  const keyOf = (item: unknown) => (item && typeof item === 'object' ? (item as { value?: unknown; label?: unknown }).value ?? (item as { label?: unknown }).label : item);
  const answers = (valueOf(field) ?? {}) as Record<string, unknown>;
  const cols = (field.props?.columns as unknown[]) ?? [];
  const typed = ['text', 'number', 'select'].includes(String(field.props?.inputType));
  rows.forEach((rowLabel, rowIndex) => {
    const rowY = y + (rowIndex + 1) * CELL_H;
    doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
    doc.rect(x, rowY, width, CELL_H, 'S');
    setText(doc, INK);
    if (labelW) {
      const text = (doc.splitTextToSize(rowLabel, labelW - 3) as string[])[0] ?? '';
      doc.text(text, x + 2, rowY + CELL_H / 2 + ptToMm(cfg.valueFontSize) * 0.36);
    }
    const answer = answers[String(keyOf(((field.props?.rows as unknown[]) ?? [])[rowIndex]))];
    cols.forEach((col, index) => {
      const key = keyOf(col);
      const mark = typed ? (answer && typeof answer === 'object' ? (answer as Record<string, unknown>)[String(key)] : undefined) : (Array.isArray(answer) ? answer.includes(key) : answer === key) ? 'X' : '';
      if (mark !== undefined && mark !== '') doc.text(numberText(mark, undefined), x + labelW + (index + 0.5) * dataW, rowY + CELL_H / 2 + ptToMm(cfg.valueFontSize) * 0.36, { align: 'center' });
    });
  });
}

function drawNote(
  doc: jsPDF,
  field: FieldDefinition,
  x: number,
  y: number,
  width: number,
  cfg: ResolvedPDFConfig
) {
  const text = noteText(field);
  if (!text) return;
  const pt = noteFontSize(field, cfg);
  const boxed = isBoxedNote(field);
  const isHeading = field.type === 'heading' || field.type === 'header';

  doc.setFontSize(pt);
  const lines = doc.splitTextToSize(text, width - (boxed ? PAD_X * 4 : 0)) as string[];
  const bodyH = lines.length * lineHeight(pt);

  if (boxed) {
    doc.setFillColor(245, 243, 255);
    doc.setDrawColor(221, 214, 254);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, width, bodyH + 4, 1.2, 1.2, 'FD');
    doc.setTextColor(76, 29, 149);
  } else if (isHeading) {
    setText(doc, INK);
  } else {
    setText(doc, MUTED);
  }

  doc.setFont(current.family, isHeading ? 'bold' : 'normal');
  doc.text(lines, x + (boxed ? PAD_X * 2 : 0), y + (boxed ? 2 : 0) + ptToMm(pt));
  doc.setFont(current.family, 'normal');
}

/** Draw one field. Returns the y coordinate immediately below it. */
function drawField(
  doc: jsPDF,
  field: FieldDefinition,
  x: number,
  y: number,
  width: number,
  cfg: ResolvedPDFConfig
): number {
  const shape = shapeOf(field);
  let cursor = y;

  cursor = drawLabel(doc, labelLinesFor(doc, field, width, cfg), x, cursor, cfg);

  const h = controlHeight(doc, field, width, cfg);
  doc.setFont(current.family, 'normal');
  doc.setFontSize(cfg.valueFontSize);

  switch (shape) {
    case 'space':
      break;

    case 'rule':
      doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
      doc.setLineWidth(0.3);
      doc.line(x, cursor + 1, x + width, cursor + 1);
      break;

    case 'note':
      drawNote(doc, field, x, cursor, width, cfg);
      break;

    case 'button': {
      // Sized to its text, not a fixed width — "Record worksheet" overflowed a
      // hardcoded 52mm pill and was clipped mid-word.
      const caption = labelOf(field) || 'Submit';
      doc.setFont(current.family, 'bold');
      const w = Math.min(Math.max(doc.getTextWidth(caption) + 10, 26), width);
      doc.setFont(current.family, 'normal');
      doc.setFillColor(ACCENT.r, ACCENT.g, ACCENT.b);
      doc.setDrawColor(ACCENT.r, ACCENT.g, ACCENT.b);
      doc.roundedRect(x, cursor, w, INPUT_H, 1.4, 1.4, 'FD');
      doc.setTextColor(255, 255, 255);
      doc.setFont(current.family, 'bold');
      doc.text(caption, x + w / 2, cursor + INPUT_H / 2 + ptToMm(cfg.valueFontSize) * 0.36, {
        align: 'center',
      });
      doc.setFont(current.family, 'normal');
      break;
    }

    case 'toggle': {
      const on = valueOf(field) === true;
      doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
      doc.setLineWidth(0.3);
      if (field.type === 'checkbox') {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(x, cursor + 0.9, 3.4, 3.4, 0.5, 0.5, 'FD');
        if (on) tick(doc, x, cursor + 0.9, 3.4);
      } else {
        doc.setFillColor(on ? ACCENT.r : 228, on ? ACCENT.g : 228, on ? ACCENT.b : 231);
        doc.roundedRect(x, cursor + 0.9, 7, 3.6, 1.8, 1.8, 'F');
        doc.setFillColor(255, 255, 255);
        doc.circle(on ? x + 5.2 : x + 1.8, cursor + 2.7, 1.3, 'F');
      }
      setText(doc, INK);
      const text = (doc.splitTextToSize(labelOf(field), width - 10) as string[])[0] ?? '';
      doc.text(text, x + (field.type === 'checkbox' ? 5.4 : 9), cursor + 3.5);
      break;
    }

    case 'options':
      drawOptions(doc, field, x, cursor, width, cfg);
      break;

    case 'grid':
      drawGrid(doc, field, x, cursor, width, cfg);
      break;

    case 'textarea':
    case 'input':
    default: {
      frame(doc, x, cursor, width, h);
      const image = signatureImage(field);
      if (image) {
        doc.addImage(image, x + PAD_X, cursor + 1, Math.min(width - PAD_X * 2, (h - 2) * 3), h - 2);
        break;
      }
      // A signature without a picture prints its approval, if given, and is
      // otherwise an empty box: never a placeholder, nor words of the
      // report's own about whether it was signed.
      const value = field.type === 'signature' ? cleanText(cfg.approvals?.[field.name ?? field.id]) : displayValue(field);
      const text = value || placeholderFor(field);
      if (text) {
        setText(doc, value ? INK : PLACEHOLDER);
        const lines = doc.splitTextToSize(text, width - PAD_X * 2) as string[];
        if (shape === 'textarea') {
          doc.text(lines, x + PAD_X, cursor + 3.4);
        } else {
          centredText(doc, lines[0], x + PAD_X, cursor, h, cfg.valueFontSize);
        }
      }
      // A select is the one input with an affordance worth drawing: without
      // the chevron it is indistinguishable from a text box.
      if (field.type === 'select' || field.type === 'dropdown') {
        doc.setDrawColor(MUTED.r, MUTED.g, MUTED.b);
        doc.setLineWidth(0.35);
        const cx = x + width - 4;
        const cy = cursor + h / 2 - 0.5;
        doc.line(cx - 1.2, cy, cx, cy + 1.2);
        doc.line(cx, cy + 1.2, cx + 1.2, cy);
      }
      break;
    }
  }

  setText(doc, INK);
  return cursor + h + FIELD_GAP;
}

// ---------------------------------------------------------------------------
// Flow
// ---------------------------------------------------------------------------

/** Mutable cursor threaded through the layout so page breaks stay in one place. */
interface Flow {
  y: number;
  page: number;
}

/** The lowest y content may reach on a page, above the page numbers. */
const pageBottom = (doc: jsPDF, cfg: ResolvedPDFConfig) =>
  doc.internal.pageSize.getHeight() - cfg.margin - (cfg.pageNumbers ? 8 : 0);

function newPage(doc: jsPDF, flow: Flow, cfg: ResolvedPDFConfig): void {
  doc.addPage();
  flow.page += 1;
  flow.y = cfg.margin;
}

function ensureSpace(doc: jsPDF, flow: Flow, needed: number, cfg: ResolvedPDFConfig): void {
  if (flow.y + needed <= pageBottom(doc, cfg)) return;
  newPage(doc, flow, cfg);
}

/**
 * Draw a text block — a long answer, a long note — that is taller than a
 * whole page, a page's worth at a time. It used to be moved to a fresh page
 * and drawn on past the bottom edge, where the rest was cut off.
 */
function drawAcrossPages(doc: jsPDF, field: FieldDefinition, x: number, width: number, flow: Flow, cfg: ResolvedPDFConfig) {
  const note = shapeOf(field) === 'note';
  const boxed = note && isBoxedNote(field);
  const framed = !note || boxed;
  const pt = note ? noteFontSize(field, cfg) : cfg.valueFontSize;
  const inset = note ? (boxed ? PAD_X * 2 : 0) : PAD_X;
  const pad = framed ? 3 : 1;
  const lh = lineHeight(pt);

  doc.setFontSize(pt);
  const text = note ? noteText(field) : displayValue(field);
  const lines = doc.splitTextToSize(text, width - inset * 2) as string[];

  const labelLines = note ? [] : labelLinesFor(doc, field, width, cfg);
  const labelH = labelLines.length ? labelLines.length * lineHeight(cfg.labelFontSize) + LABEL_GAP : 0;
  ensureSpace(doc, flow, labelH + lh * 3 + pad, cfg);
  flow.y = drawLabel(doc, labelLines, x, flow.y, cfg);

  const isHeading = field.type === 'heading' || field.type === 'header';
  for (let i = 0; i < lines.length; ) {
    const fit = Math.floor((pageBottom(doc, cfg) - flow.y - pad) / lh);
    if (fit < 1) {
      newPage(doc, flow, cfg);
      continue;
    }
    const chunk = lines.slice(i, i + fit);
    const h = chunk.length * lh + pad;
    if (boxed) {
      doc.setFillColor(245, 243, 255);
      doc.setDrawColor(221, 214, 254);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, flow.y, width, h, 1.2, 1.2, 'FD');
      doc.setTextColor(76, 29, 149);
    } else if (framed) {
      frame(doc, x, flow.y, width, h);
      setText(doc, INK);
    } else {
      setText(doc, isHeading ? INK : MUTED);
    }
    doc.setFontSize(pt);
    doc.setFont(current.family, isHeading ? 'bold' : 'normal');
    doc.text(chunk, x + inset, flow.y + (framed ? 2 : 0) + ptToMm(pt));
    flow.y += h;
    i += chunk.length;
    if (i < lines.length) newPage(doc, flow, cfg);
  }
  doc.setFont(current.family, 'normal');
  setText(doc, INK);
  flow.y += FIELD_GAP;
}

const CONTAINER_TITLE_H = 8;

const isContainer = (field: FieldDefinition) =>
  Boolean(field.children?.length) && componentRegistry.get(field.type)?.isContainer === true;

/**
 * Draw a container (panel, card, fieldset, step) as a titled frame around its
 * children, laid out with the same row grouping as the top level.
 */
function drawContainer(
  doc: jsPDF,
  field: FieldDefinition,
  x: number,
  width: number,
  flow: Flow,
  cfg: ResolvedPDFConfig
): void {
  const children = field.children ?? [];
  if (!children.length) return;

  const title = labelOf(field);
  ensureSpace(doc, flow, CONTAINER_TITLE_H + INPUT_H * 2, cfg);

  const startY = flow.y;
  const startPage = flow.page;
  const inset = 3;

  if (title) {
    doc.setFontSize(cfg.labelFontSize + 0.5);
    doc.setFont(current.family, 'bold');
    setText(doc, INK);
    doc.text(title, x + inset, flow.y + 5.2);
    flow.y += CONTAINER_TITLE_H;
  } else {
    flow.y += inset;
  }

  drawRows(doc, children, x + inset, width - inset * 2, flow, cfg);
  flow.y += 1;

  // Only frame the group when it did not span a page — a border drawn across
  // a break would run off one page and float on the next.
  if (flow.page === startPage) {
    doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, startY, width, flow.y - startY, 1.6, 1.6, 'S');
  }
  flow.y += FIELD_GAP;
}

/** Lay out a list of fields, grouping them into rows exactly as the renderer does. */
function drawRows(
  doc: jsPDF,
  fields: FieldDefinition[],
  x: number,
  width: number,
  flow: Flow,
  cfg: ResolvedPDFConfig
): void {
  for (const row of groupFieldsByRow(fields)) {
    const explicit = isExplicitRow(row);

    if (explicit && row.length > 1) {
      const gap = 4;
      const totalSpan = row.reduce((sum, f) => sum + getColumnSpan(f), 0);
      const usable = width - gap * (row.length - 1);

      // Widths are proportional to the span already summed here; the callee
      // must not scale them again, which is how a three-column row previously
      // ended up drawn at a third of its own width.
      const widths = row.map((f) => (getColumnSpan(f) / totalSpan) * usable);
      const tallest = Math.max(
        ...row.map((f, i) => (isContainer(f) ? INPUT_H * 3 : fieldHeight(doc, f, widths[i], cfg)))
      );
      ensureSpace(doc, flow, tallest, cfg);

      const rowY = flow.y;
      let cursorX = x;
      row.forEach((field, index) => {
        if (isContainer(field)) {
          const nested: Flow = { y: rowY, page: flow.page };
          drawContainer(doc, field, cursorX, widths[index], nested, cfg);
          flow.y = Math.max(flow.y, nested.y);
        } else {
          const end = drawField(doc, field, cursorX, rowY, widths[index], cfg);
          flow.y = Math.max(flow.y, end);
        }
        cursorX += widths[index] + gap;
      });
      continue;
    }

    for (const field of row) {
      const items = valueOf(field);
      if (componentRegistry.get(field.type)?.ownsChildValues && Array.isArray(items) && items.length) {
        // Each item, with its own answers: a repeater holds one set of values per item.
        const outer = current.values;
        items.forEach((item, i) => {
          current.values = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          drawContainer(doc, { ...field, props: { ...field.props, label: `${labelOf(field)} ${String(i + 1)}` } }, x, width, flow, cfg);
        });
        current.values = outer;
        continue;
      }
      if (isContainer(field)) {
        drawContainer(doc, field, x, width, flow, cfg);
        continue;
      }
      const needed = fieldHeight(doc, field, width, cfg);
      if (field.type === 'table' && needed > pageBottom(doc, cfg) - flow.y) {
        drawTableAcross(doc, field, x, width, flow, cfg);
        continue;
      }
      const shape = shapeOf(field);
      if ((shape === 'textarea' || shape === 'note') && needed > pageBottom(doc, cfg) - cfg.margin) {
        drawAcrossPages(doc, field, x, width, flow, cfg);
        continue;
      }
      ensureSpace(doc, flow, needed, cfg);
      flow.y = drawField(doc, field, x, flow.y, width, cfg);
    }
  }
}

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

type Drawing = Pick<jsPDF, 'text' | 'rect' | 'roundedRect' | 'circle' | 'line'>;

/**
 * Set the page's reading direction for the length of one export; returns the
 * function that puts `doc` back.
 *
 * Every string goes through jsPDF's bidi pass as logical text, so a Hebrew or
 * Arabic run comes out in reading order: by default jsPDF takes its input to
 * be in visual order already and printed those runs backwards.
 *
 * Right to left, each shape's x is reflected across the page as it is drawn,
 * and text is anchored at the edge it starts from, so the one layout below
 * serves both directions.
 */
function setDirection(doc: jsPDF, rtl: boolean): () => void {
  const drawing = doc as unknown as Record<keyof Drawing, (...args: any[]) => jsPDF>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const names = ['text', 'rect', 'roundedRect', 'circle', 'line'] as const;
  const saved = names.map((name) => [name, Object.getOwnPropertyDescriptor(doc, name)] as const);
  const original = Object.fromEntries(names.map((name) => [name, drawing[name].bind(doc)])) as typeof drawing;
  const width = doc.internal.pageSize.getWidth();
  const flip = (x: number) => (rtl ? width - x : x);
  const bidi = { isInputVisual: false, isOutputVisual: true, isInputRtl: rtl, isOutputRtl: false, isSymmetricSwapping: true };
  const mirrored = { left: 'right', right: 'left', center: 'center', justify: 'justify' } as const;

  // ☐ ☒ ✓ as shapes in the text's ink, where two spaces hold their place: no font is relied on to have them.
  drawing.text = (text: string | string[], x: number, y: number, options: { align?: keyof typeof mirrored } = {}, ...rest) => {
    const lines = ([] as string[]).concat(text);
    const em = ptToMm(doc.getFontSize());
    const ink = doc.getTextColor();
    lines.forEach((line, i) => {
      const flat = line.replace(MARKS, '  ');
      const start = x - (options.align === 'right' ? 1 : options.align === 'center' ? 0.5 : 0) * doc.getTextWidth(flat);
      const base = y + i * em * doc.getLineHeightFactor();
      for (const m of line.matchAll(MARKS)) {
        const s = em * 0.62;
        const at = start + doc.getTextWidth(flat.slice(0, m.index)) + (doc.getTextWidth('  ') - s) / 2;
        doc.setDrawColor(ink).setLineWidth(em * 0.07);
        if (m[0] === '✓') drawing.line(at, base - s * 0.4, at + s * 0.3, base - s * 0.05), drawing.line(at + s * 0.3, base - s * 0.05, at + s * 0.9, base - s * 0.9);
        else drawing.rect(at, base - s, s, s);
        if (m[0] === '☒') drawing.line(at, base - s, at + s, base), drawing.line(at + s, base - s, at, base);
      }
    });
    return original.text(lines.map((l) => l.replace(MARKS, '  ')), flip(x), y, { ...options, ...bidi, align: rtl ? mirrored[options.align ?? 'left'] : options.align }, ...rest);
  };
  if (rtl) {
    drawing.rect = (x: number, y: number, w: number, ...rest) => original.rect(flip(x) - w, y, w, ...rest);
    drawing.roundedRect = (x: number, y: number, w: number, ...rest) => original.roundedRect(flip(x) - w, y, w, ...rest);
    drawing.circle = (x: number, ...rest) => original.circle(flip(x), ...rest);
    drawing.line = (x1: number, y1: number, x2: number, ...rest) => original.line(flip(x1), y1, flip(x2), ...rest);
  }
  return () => {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(doc, name, descriptor);
      else delete drawing[name];
    }
  };
}

/** Register `font` with `doc` and return the family to draw with. */
function registerFont(doc: jsPDF, font: PDFFont | undefined): string {
  if (!font) return 'helvetica';
  const file = (style: 'normal' | 'bold') => `${font.family}-${style}.ttf`;
  doc.addFileToVFS(file('normal'), font.normal);
  doc.addFont(file('normal'), font.family, 'normal');
  if (font.bold) doc.addFileToVFS(file('bold'), font.bold);
  doc.addFont(file(font.bold ? 'bold' : 'normal'), font.family, 'bold');
  return font.family;
}

export function exportFormToPDF(schema: FormSchema, config: PDFExportConfig = {}): jsPDF {
  const cfg: ResolvedPDFConfig = { ...DEFAULT_CONFIG, ...config };
  const doc = new jsPDF({
    orientation: cfg.orientation,
    unit: 'mm',
    format: config.format ?? 'a4',
  });

  const previous = { ...current };
  current.family = registerFont(doc, cfg.font);
  current.unicode = Boolean(cfg.font);
  current.values = cfg.values;
  current.rtl = (cfg.direction ?? schema.settings?.direction) === 'rtl';
  current.locale = schema.settings?.locale;
  const restore = setDirection(doc, current.rtl);
  try {
    const pageWidth = doc.internal.pageSize.getWidth();
    const contentWidth = pageWidth - cfg.margin * 2;
    const flow: Flow = { y: cfg.margin, page: 1 };

    const title = cleanText(cfg.title ?? schema.title ?? '');
    if (title) {
      doc.setFontSize(16);
      doc.setFont(current.family, 'bold');
      setText(doc, INK);
      doc.text(title, cfg.margin, flow.y + 5);
      flow.y += 9;
    }

    if (cfg.includeDescription && schema.description) {
      doc.setFontSize(cfg.valueFontSize);
      doc.setFont(current.family, 'normal');
      setText(doc, MUTED);
      const lines = doc.splitTextToSize(cleanText(schema.description), contentWidth) as string[];
      doc.text(lines, cfg.margin, flow.y + 3);
      flow.y += lines.length * lineHeight(cfg.valueFontSize) + 3;
    }

    if (title || schema.description) {
      doc.setDrawColor(BORDER.r, BORDER.g, BORDER.b);
      doc.setLineWidth(0.3);
      doc.line(cfg.margin, flow.y, pageWidth - cfg.margin, flow.y);
      flow.y += 6;
    }

    drawRows(doc, schema.fields, cfg.margin, contentWidth, flow, cfg);

    // A controlled document's details on every page: its header and number above, its footer below.
    const d = schema.document;
    const ref = d ? [d.number && `No. ${d.number}`, d.revision && `Rev. ${d.revision}`, d.issued && `Issued ${d.issued}`].filter(Boolean).join('  ·  ') : '';
    const total = doc.getNumberOfPages();
    const pageHeight = doc.internal.pageSize.getHeight();
    for (let page = 1; page <= total; page += 1) {
      doc.setPage(page);
      doc.setFontSize(7.5);
      doc.setFont(current.family, 'normal');
      setText(doc, MUTED);
      if (d?.header) doc.text(cleanText(d.header), cfg.margin, cfg.margin / 2);
      if (ref) doc.text(cleanText(ref), pageWidth - cfg.margin, cfg.margin / 2, { align: 'right' });
      if (d?.footer) doc.text(cleanText(d.footer), cfg.margin, pageHeight - cfg.margin / 2);
      setText(doc, PLACEHOLDER);
      if (cfg.pageNumbers) {
        doc.text(`Page ${page} of ${total}`, pageWidth / 2, pageHeight - cfg.margin / 2, {
          align: 'center',
        });
      }
    }
    return doc;
  } finally {
    restore();
    current.family = previous.family;
    current.unicode = previous.unicode;
    current.rtl = previous.rtl;
    current.locale = previous.locale;
    current.values = previous.values;
  }
}

/** Export and trigger a browser download. */
export function downloadFormAsPDF(schema: FormSchema, config: PDFExportConfig = {}): void {
  const doc = exportFormToPDF(schema, config);
  doc.save(`${schema.id || 'form'}-${Date.now()}.pdf`);
}
