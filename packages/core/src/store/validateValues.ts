import type { FormStore } from '../types';
import type { FieldDefinition, FormSchema } from '../types/schema';
import { componentRegistry, type FieldTypeRegistry, type FieldTypeDescriptor } from '../registry';
import { builtInTypeFactsOf, type BuiltInTypeFacts } from '../registry/serverTypes';
import { hasExpressionEvaluator } from '../engine/computedEngine';
import { t } from '../engine/i18nEngine';
import { todayIn } from '../utils/date';
import { migrateSchema } from '../utils/migrateSchema';
import { normalizeOptions } from '../utils/options';
import { tableItemFields } from '../utils/tableColumns';
import { valueTypeOf } from '../utils/sensitiveValues';
import { validateSchema, type SchemaIssue } from '../utils/validateSchema';
import { isRecord } from '../utils/valuePath';
import { formStoreState, pickKnownValues, withFixedPresets, type SetFormState } from './formStoreCore';

export interface ValidateValuesOptions {
  /**
   * The field types, for the rules each implies. The built-in types are
   * known without registering anything — a Next.js route handler cannot
   * register the components, a client module — so this is for custom types
   * (`registerFieldType`), and for built-in ones registered with other
   * descriptors. The global registry by default.
   */
  registry?: FieldTypeRegistry;
  /** Language of the default messages, such as `es`. */
  locale?: string;
  /**
   * Keep keys that no field of the form holds in `values`. Off by default:
   * a request can carry anything, `role: 'admin'` included.
   */
  keepUnknownKeys?: boolean;
  /**
   * The respondent's time zone, an IANA name such as `Pacific/Auckland`, so
   * `'today'` in date limits and conditions is their today, not the
   * server's. The browser's is `Intl.DateTimeFormat().resolvedOptions().timeZone`;
   * send it with the submission. The server's own zone when omitted.
   */
  timeZone?: string;
}

/**
 * The outcome of `validateValues`: the values the form would submit, or the
 * errors it would show, keyed as the renderer keys them — by field name, and
 * by item path inside a repeater (`lines.1.sku`). A request that is not a
 * form's values at all, or a schema that is not a valid form, is reported
 * under `_form`, with the schema's problems in `issues`.
 */
export type ValuesValidation =
  | { valid: true; values: Record<string, unknown>; errors: Record<string, never> }
  | { valid: false; values?: undefined; errors: Record<string, string>; issues?: SchemaIssue[] };

/** How deep a submitted value may nest: far beyond any form's, short of any stack's. */
const MAX_VALUE_DEPTH = 64;
/** How deep a schema may nest as JSON, before `validateSchema` reads it. */
const MAX_SCHEMA_DEPTH = 512;

/** Whether `value` nests deeper than `limit`, found without recursion. */
function nestsDeeperThan(value: unknown, limit: number): boolean {
  const stack: Array<[unknown, number]> = [[value, 0]];
  while (stack.length) {
    const [current, depth] = stack.pop()!;
    if (current === null || typeof current !== 'object') continue;
    if (depth >= limit) return true;
    for (const child of Object.values(current as object)) stack.push([child, depth + 1]);
  }
  return false;
}

/** Whether a field, at any depth, is computed. */
function hasComputedField(fields: FieldDefinition[]): boolean {
  const stack = [...fields];
  while (stack.length) {
    const field = stack.pop()!;
    if (!isRecord(field)) continue;
    if (field.computed || tableItemFields(field)?.some((item) => item.computed)) return true;
    if (Array.isArray(field.children)) stack.push(...field.children);
    const inline = (field.props as { formSchema?: FormSchema } | undefined)?.formSchema;
    if (inline && Array.isArray(inline.fields)) stack.push(...inline.fields);
  }
  return false;
}

/**
 * Checks only a server makes: that each value has its type's shape, and that
 * a choice is one of the field's options (unless it allows its own). The
 * form's controls cannot produce anything else; a request can.
 */
function serverRules(facts: BuiltInTypeFacts | undefined, props: Record<string, unknown>) {
  const rules: FieldDefinition['validation'] & object = [];
  if (facts?.kind) rules.push({ type: 'valueKind', value: facts.kind });
  if (facts?.choices && !props.allowCustom && !props.allowCustomValue && !props.optionsUrl) {
    const options = normalizeOptions(props.options);
    if (options.length) rules.push({ type: 'oneOf', value: options.map((option) => option.value) });
  }
  return rules;
}

/**
 * The field types as a server checks with them: each registered descriptor,
 * or the built-in type's facts where none is registered, with the server's
 * own rules added to the ones the type implies.
 */
function serverRegistry(registered: FieldTypeRegistry): FieldTypeRegistry {
  const view = {
    has: (type: string) => view.get(type) !== undefined,
    get(type: string) {
      const descriptor = registered.get(type);
      const facts = builtInTypeFactsOf(type);
      if (!descriptor && !facts) return undefined;
      const implied = descriptor ? descriptor.impliedRules : facts?.impliedRules;
      return {
        type,
        label: type,
        ...facts,
        ...valueTypeOf(type, registered),
        ...descriptor,
        impliedRules: (props: Record<string, unknown>) => [...(implied?.(props) ?? []), ...serverRules(facts, props)],
      } as FieldTypeDescriptor;
    },
  };
  return view as unknown as FieldTypeRegistry;
}

/**
 * Check submitted values the way the form does, and stricter where only a
 * request could differ.
 *
 * It runs the form store the renderer runs — the same rules (required,
 * lengths, bounds, email, URL, pattern, phone, date limits, custom
 * validators), the same conditions deciding what is shown, and the same
 * computed values, computed again rather than taken from the request — then
 * submits. It always checks, whatever `settings.validateOnSubmit` says, and
 * on top it checks that each value has its type's shape and that a choice is
 * one of the field's options. A field that conditions hide is neither
 * checked nor kept, nor is a key no field holds, so `values` is what
 * `onSubmit` would have received. The browser's checks help people fill a
 * form in; this is the one an API can rely on.
 *
 * It throws only when the server cannot check the form at all: the form has
 * computed fields and no expression evaluator is installed
 * (`setExpressionEvaluator`).
 *
 * ```ts
 * import { validateValues } from '@kraftwizard/forms-core/server/validate';
 *
 * const result = await validateValues(form.schema, await req.json());
 * if (!result.valid) return Response.json({ errors: result.errors }, { status: 422 });
 * ```
 */
export async function validateValues(
  schema: FormSchema,
  values: Record<string, unknown>,
  options: ValidateValuesOptions = {}
): Promise<ValuesValidation> {
  // Spanish and French come with the first check that asks for them: 3 kB of
  // this entry, which most servers run in one language.
  if (/^(es|fr)\b/i.test(options.locale ?? '')) await import('@kraftwizard/forms-core/locales').catch(() => undefined);
  const msg = (key: string) => t(key, undefined, options.locale);
  const registry = serverRegistry(options.registry ?? componentRegistry);

  // A schema that is not a valid form, or one built to exhaust the stack,
  // is reported rather than thrown on.
  if (nestsDeeperThan(schema, MAX_SCHEMA_DEPTH)) return { valid: false, errors: { _form: msg('validation.unchecked') } };
  const problems = validateSchema(schema, { registry }).issues.filter((issue) => issue.severity === 'error');
  if (problems.length) return { valid: false, errors: { _form: msg('validation.unchecked') }, issues: problems };

  const form = migrateSchema(schema);
  if (!hasExpressionEvaluator() && hasComputedField(form.fields)) {
    throw new Error(
      '[KraftWizard] validateValues: this form has computed fields, and no expression evaluator is installed to compute them. ' +
        'Install one first: setExpressionEvaluator(evaluateExpression), from @kraftwizard/expressions.'
    );
  }

  if (!isRecord(values) || nestsDeeperThan(values, MAX_VALUE_DEPTH)) return { valid: false, errors: { _form: msg('validation.invalid') } };
  if (options.timeZone !== undefined) {
    // A zone usually comes with the request; one that is no zone is the request's fault.
    try {
      todayIn(options.timeZone);
    } catch {
      return { valid: false, errors: { _form: msg('validation.invalid') } };
    }
  }
  const submitted = withFixedPresets(form, registry, options.keepUnknownKeys ? values : pickKnownValues(form, registry, values));

  let accepted: Record<string, unknown> | undefined;
  let rejected: Record<string, string> | undefined;
  try {
    const { init } = formStoreState(
      form,
      {
        initialValues: submitted,
        registry,
        locale: options.locale,
        timeZone: options.timeZone,
        onSubmit: (kept) => {
          accepted = kept;
        },
        onError: (errors) => {
          rejected = errors;
        },
      },
      { alwaysValidate: true }
    );

    // The store's state in a plain object: nothing subscribes on a server.
    let state: FormStore;
    const set: SetFormState = (partial) => {
      state = { ...state, ...(typeof partial === 'function' ? partial(state) : partial) };
    };
    state = init(set, () => state);
    await state.submit();
  } catch (error) {
    // A form the store could not run is not a form that passed.
    console.error('[KraftWizard] validateValues could not check this submission:', error);
    return { valid: false, errors: rejected ?? { _form: msg('validation.unchecked') } };
  }
  if (rejected) return { valid: false, errors: rejected };
  return { valid: true, values: accepted ?? {}, errors: {} };
}
