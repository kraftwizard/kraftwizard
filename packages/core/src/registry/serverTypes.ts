import { tableItemFields } from '../utils/tableColumns';
import type { ValidationRule } from '../types/schema';
import type { FieldTypeDescriptor } from './descriptor';

/**
 * What the built-in field types mean for a value, without their components:
 * which hold input, the value each starts empty with, the rules each implies
 * from its props, and the shape of value each takes. `validateValues` checks
 * a submission with this table where the components are not registered — in
 * a Next.js route handler they cannot be, as the components package is a
 * client module — and `@kraftwizard/forms-components` builds its descriptors
 * on it, so the two cannot drift (`components/src/test/serverTypes.test.ts`
 * holds them together).
 */

/** The shape of value a type takes, as a submission carries it. */
export type ValueKind =
  /** Text. */
  | 'string'
  /** A finite number. */
  | 'number'
  /** `true` or `false`. */
  | 'boolean'
  /** One option's value: text, a number or `true`/`false`. */
  | 'choice'
  /** Several options' values, or several texts. */
  | 'choices'
  /** A record of answers (a date range, a matrix). */
  | 'record'
  /** Rows of answers (a repeater, a table). */
  | 'records';

export interface BuiltInTypeFacts
  extends Pick<FieldTypeDescriptor, 'isInput' | 'aliases' | 'impliedRules'> {
  /** The empty value, when a simple one: a tick box starts `false`. */
  defaultValue?: unknown;
  /** The value's shape; unchecked where absent (a file, a signature). */
  kind?: ValueKind;
  /** Its value is one of its options (`one`), or a list of them (`many`). */
  choices?: 'one' | 'many';
  /** The fields of its rows, when it holds rows that aren't its `children`. */
  itemFields?: FieldTypeDescriptor['itemFields'];
}

const num = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v)
    ? v
    : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))
      ? Number(v)
      : undefined;

function textRules(p: Record<string, unknown>): ValidationRule[] {
  const rules: ValidationRule[] = [];
  const min = num(p.minLength);
  const max = num(p.maxLength);
  if (min !== undefined) rules.push({ type: 'minLength', value: min });
  if (max !== undefined) rules.push({ type: 'maxLength', value: max });
  if (typeof p.pattern === 'string' && p.pattern) rules.push({ type: 'pattern', value: p.pattern });
  return rules;
}

function numberRules(p: Record<string, unknown>): ValidationRule[] {
  const rules: ValidationRule[] = [];
  const min = num(p.min);
  const max = num(p.max);
  if (min !== undefined) rules.push({ type: 'min', value: min });
  if (max !== undefined) rules.push({ type: 'max', value: max });
  return rules;
}

function dateRules(p: Record<string, unknown>): ValidationRule[] {
  const rules: ValidationRule[] = [];
  if (typeof p.minDate === 'string' && p.minDate) rules.push({ type: 'minDate', value: p.minDate });
  if (typeof p.maxDate === 'string' && p.maxDate) rules.push({ type: 'maxDate', value: p.maxDate });
  // 'today' is resolved at validation time, not when the form loads.
  if (p.disablePast) rules.push({ type: 'minDate', value: 'today' });
  if (p.disableFuture) rules.push({ type: 'maxDate', value: 'today' });
  return rules;
}

/**
 * A pattern is complete or empty: a half-typed phone number is not a phone
 * number, and used to pass `required`. The value holds one character per
 * position, so complete means as long as the positions are many.
 */
function patternRules(p: Record<string, unknown>): ValidationRule[] {
  const format = typeof p.format === 'string' ? p.format : '';
  const slot = typeof p.patternChar === 'string' && p.patternChar.length === 1 ? p.patternChar : '#';
  const positions = format.split(slot).length - 1;
  return positions > 0 ? [{ type: 'minLength', value: positions }] : [];
}

/**
 * A list's minimum as a rule. The repeater and the table start with that
 * many items, but a record loaded with fewer was let through: the minimum
 * was enforced only by padding the value on mount, which made a fresh form
 * dirty.
 */
const atLeast = (props: Record<string, unknown>, key: string): ValidationRule[] => {
  const min = Number(props[key]);
  return min > 0 ? [{ type: 'minLength', value: min }] : [];
};

const STATIC: BuiltInTypeFacts = { isInput: false };

/** The built-in field types, by type. */
export const builtInTypeFacts: Readonly<Record<string, BuiltInTypeFacts>> = /* @__PURE__ */ Object.freeze({
  text: { aliases: ['input'], defaultValue: '', kind: 'string', impliedRules: textRules },
  textarea: { defaultValue: '', kind: 'string', impliedRules: textRules },
  number: { defaultValue: null, kind: 'number', impliedRules: numberRules },
  email: { defaultValue: '', kind: 'string', impliedRules: () => [{ type: 'email' }] },
  password: { defaultValue: '', kind: 'string', impliedRules: textRules },
  search: { defaultValue: '', kind: 'string' },
  phone: { defaultValue: '', kind: 'string', impliedRules: () => [{ type: 'phone' }] },
  url: { defaultValue: '', kind: 'string', impliedRules: () => [{ type: 'url' }] },
  numberFormat: { defaultValue: null, kind: 'number', impliedRules: numberRules },
  patternFormat: { defaultValue: '', kind: 'string', impliedRules: patternRules },
  select: { aliases: ['dropdown'], defaultValue: '', kind: 'choice', choices: 'one' },
  checkbox: { defaultValue: false, kind: 'boolean' },
  checkboxGroup: { kind: 'choices', choices: 'many' },
  radio: { aliases: ['radioGroup'], defaultValue: '', kind: 'choice', choices: 'one' },
  switch: { aliases: ['toggle'], defaultValue: false, kind: 'boolean' },
  autocomplete: { defaultValue: '', kind: 'choice' },
  tags: { aliases: ['tagPicker'], kind: 'choices' },
  multiselect: { kind: 'choices', choices: 'many' },
  date: { aliases: ['datePicker', 'calendar'], defaultValue: '', kind: 'string', impliedRules: dateRules },
  time: { aliases: ['timePicker'], defaultValue: '', kind: 'string' },
  datetime: { defaultValue: '', kind: 'string', impliedRules: dateRules },
  dateRange: { kind: 'record', impliedRules: dateRules },
  slider: { impliedRules: numberRules },
  range: {},
  rating: { defaultValue: null, kind: 'number' },
  color: { aliases: ['colorPicker'], defaultValue: '', kind: 'string' },
  file: { aliases: ['uploader'] },
  signature: { defaultValue: '', kind: 'string' },
  richtext: { aliases: ['richTextEditor'], defaultValue: '', kind: 'string' },
  matrix: { kind: 'record' },
  table: { kind: 'records', impliedRules: (props) => atLeast(props, 'minRows'), itemFields: tableItemFields },
  repeater: { kind: 'records', impliedRules: (props) => atLeast(props, 'minItems') },
  qrcode: { defaultValue: '', kind: 'string' },
  button: STATIC,
  reset: STATIC,
  divider: STATIC,
  label: STATIC,
  heading: { ...STATIC, aliases: ['header'] },
  spacer: STATIC,
  alert: { ...STATIC, aliases: ['message'] },
  image: STATIC,
  staticText: { ...STATIC, aliases: ['staticContent'] },
  html: STATIC,
  link: STATIC,
  progress: { ...STATIC, aliases: ['progressLine'] },
  progressCircle: STATIC,
  tooltip: STATIC,
  breadcrumb: STATIC,
  menu: STATIC,
  placeholder: { ...STATIC, aliases: ['placeholderGraph', 'placeholderGrid', 'placeholderParagraph'] },
  panel: STATIC,
  tabs: STATIC,
  tab: STATIC,
  wizard: STATIC,
  wizardStep: STATIC,
  columnGroup: { ...STATIC, aliases: ['columns'] },
  column: STATIC,
  cell: STATIC,
  headerCell: STATIC,
  card: STATIC,
  container: STATIC,
  modal: { ...STATIC, aliases: ['modalLayout'] },
  slot: STATIC,
  embeddedForm: STATIC,
});

let byAlias: Map<string, string> | undefined;

/** The built-in type a type name or alias names, if any. */
export function builtInTypeFactsOf(type: string): BuiltInTypeFacts | undefined {
  if (!byAlias) {
    byAlias = new Map();
    for (const [name, facts] of Object.entries(builtInTypeFacts)) {
      for (const alias of facts.aliases ?? []) byAlias.set(alias, name);
    }
  }
  const name = Object.prototype.hasOwnProperty.call(builtInTypeFacts, type) ? type : byAlias.get(type);
  return name === undefined ? undefined : builtInTypeFacts[name];
}
