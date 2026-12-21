import type { FieldDefinition, FieldTranslation, FormSchema } from '../types/schema';
import { languageOf, normaliseCode } from '../engine/localeRegistry';
import { isRecord, readOwn, writeOwn } from './valuePath';

/**
 * A schema's own text in other languages (`translations` on a field, and on
 * `settings` for the form): the form reads the entry for its locale, by its
 * exact tag, else its language, else any tag of that language, as locales
 * resolve. Text an entry doesn't give stays as written.
 */
export function translationFor<T>(table: Record<string, T> | undefined, locale: string): T | undefined {
  if (!isRecord(table)) return undefined;
  const code = normaliseCode(locale).toLowerCase();
  const language = languageOf(code);
  let ofLanguage: T | undefined;
  let anyOfLanguage: T | undefined;
  for (const [key, value] of Object.entries(table)) {
    const tag = normaliseCode(key).toLowerCase();
    if (tag === code) return value;
    if (tag === language) ofLanguage = value;
    else if (anyOfLanguage === undefined && languageOf(tag) === language) anyOfLanguage = value;
  }
  return ofLanguage ?? anyOfLanguage;
}

/**
 * `schema` with its text in `locale`: each field's text props, option labels
 * and rule messages, and the form's title, description, header and footer. The same object
 * when nothing is translated, so a schema without translations is the
 * schema it was.
 */
export function translateSchema<T extends FormSchema>(schema: T, locale: string): T {
  const fields = Array.isArray(schema.fields) ? translateFields(schema.fields, locale) : schema.fields;
  const form = translationFor(schema.settings?.translations, locale);
  if (fields === schema.fields && !form) return schema;
  const out = { ...schema, fields };
  if (typeof form?.title === 'string') out.title = form.title;
  if (typeof form?.description === 'string') out.description = form.description;
  if (schema.document && (form?.header || form?.footer)) {
    out.document = { ...schema.document, ...(form.header && { header: form.header }), ...(form.footer && { footer: form.footer }) };
  }
  return out;
}

function translateFields(list: FieldDefinition[], locale: string): FieldDefinition[] {
  let changed = false;
  const out = list.map((field) => {
    const next = isRecord(field) ? translateField(field, locale) : field;
    if (next !== field) changed = true;
    return next;
  });
  return changed ? out : list;
}

function translateField(field: FieldDefinition, locale: string): FieldDefinition {
  const entry: FieldTranslation | undefined = translationFor(field.translations, locale);
  const children = Array.isArray(field.children) ? translateFields(field.children, locale) : field.children;
  if (!isRecord(entry)) return children === field.children ? field : { ...field, children };

  const props: Record<string, unknown> = { ...field.props };
  for (const [key, value] of Object.entries(entry)) if (typeof value === 'string') writeOwn(props, key, value);
  // An option's label by its value: `{ "1": "Pequeño" }` for `{ value: 1 }`.
  const labels = entry.options;
  if (isRecord(labels) && Array.isArray(props.options)) {
    props.options = props.options.map((option: unknown) => {
      const value = isRecord(option) ? option.value : option;
      const label = readOwn(labels, String(value));
      if (typeof label !== 'string') return option;
      return isRecord(option) ? { ...option, label } : { value: option, label };
    });
  }
  const out: FieldDefinition = { ...field, props, ...(children !== field.children && { children }) };
  // A rule's own message by the rule's type, or a custom rule's validator.
  const messages = entry.messages;
  if (isRecord(messages) && Array.isArray(field.validation)) {
    out.validation = field.validation.map((rule) => {
      const message = isRecord(rule) ? readOwn(messages, String(rule.validator ?? rule.type)) : undefined;
      return typeof message === 'string' ? { ...rule, message } : rule;
    });
  }
  return out;
}
