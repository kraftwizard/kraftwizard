import { useT } from './index';
import type { Vars } from './translate';

/**
 * The strings of the worksheet editors: a table's columns, fixed rows and
 * column groups, a field's calculation and the form's document details.
 * English, with the code that shows them: these panels load when they're
 * opened, and in the catalogue the words would load up front with every
 * designer. Their keys are in `MessageKey` like any other, so `messages`
 * and language packs replace them as usual. Import this from those lazy
 * chunks only.
 */
const worksheet = {
  "col.legend": "Columns",
  "col.headerPh": "Header",
  "col.header": "Column {n} header",
  "col.type": "Column {n} type",
  "col.text": "Text",
  "col.number": "Number",
  "col.select": "Select",
  "col.checkbox": "Checkbox",
  "col.date": "Date",
  "col.new": "Column {n}",
  "col.kind": "Column {n} is filled by",
  "col.kind.entry": "The person filling in the form",
  "col.kind.readOnly": "The form: fixed text",
  "col.kind.computed": "The form: calculated",
  "col.expression": "Column {n} formula",
  "col.expressionPh": "reading * factor",
  "col.scope": "Reads this row's cells by column id ({ids}) and the form's fields.",
  "col.required": "Must be filled in",
  "col.unit": "Column {n} unit",
  "col.unitPh": "Unit",
  "col.decimals": "Column {n} decimals",
  "col.decimalsPh": "Dec.",
  "col.total": "Column {n} total",
  "col.total.none": "No total",
  "col.total.sum": "Sum",
  "col.total.avg": "Average",
  "col.total.min": "Minimum",
  "col.total.max": "Maximum",
  "col.total.count": "Count",
  "rows.legend": "Fixed rows",
  "rows.hint": "A set number of rows, with cells filled in ahead. Read-only cells can't be changed.",
  "rows.noColumns": "Add columns first.",
  "rows.rowHeader": "Row",
  "rows.actions": "Actions",
  "rows.readOnly": "read-only",
  "rows.computed": "calculated",
  "rows.cell": "Row {n}, {column}",
  "rows.remove": "Remove row {n}",
  "rows.add": "+ Add row",
  "groups.legend": "Column groups",
  "groups.hint": "Headers above the columns, left to right. Span: columns across. Rows: header rows down.",
  "groups.level": "Header row {n}",
  "groups.group": "group {n} of header row {level}",
  "groups.header": "Header of {name}",
  "groups.span": "Columns across, {name}",
  "groups.rowSpan": "Rows down, {name}",
  "groups.remove": "Remove {name}",
  "groups.new": "Group",
  "groups.add": "+ Add group",
  "groups.addLevel": "+ Add header row",
  "groups.over": "These span {n} columns; the table has {m}.",
  "calc.title": "Calculation",
  "calc.on": "Calculate this field's value",
  "calc.formula": "Formula",
  "calc.formulaPh": "price * quantity",
  "calc.inCode": "Set in code, as a function.",
  "calc.blankWhen": "Blank until these are filled",
  "calc.blankPh": "price, readings.value",
  "calc.blankHint": "Fields, or a list's column as list.column. Without them, blanks count as 0.",
  "calc.display": "Show as a result, not an input",
  "calc.sensitive": "Sensitive",
  "calc.sensitiveHint": "Personal or secret data: never kept in an unfinished response.",
  "doc.title": "Document",
  "doc.number": "Document number",
  "doc.revision": "Revision",
  "doc.issued": "Issued",
  "doc.header": "Header",
  "doc.footer": "Footer",
} as const;

/** A key of these strings. */
export type WorksheetKey = keyof typeof worksheet;

/** `useT` for these strings: a host's or a pack's over the English here. */
export function useWorksheetT() {
  const t = useT();
  return (key: WorksheetKey, vars?: Vars | null) => t(key, vars, worksheet[key]);
}
