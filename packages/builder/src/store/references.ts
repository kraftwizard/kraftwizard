import type { ConditionalAction, ConditionalWhen, FieldActionsSpec, FieldDefinition } from '@kraftwizard/forms-core';
import { componentRegistry } from '@kraftwizard/forms-core';

/**
 * Keeping references to a field pointing at it.
 *
 * A schema names other fields — by id or by name — in condition subjects and
 * targets, action `targetField`s, computed expressions and declared
 * dependencies. Renaming a field rewrote only its own `name`, and duplicating
 * one copied all of these verbatim: renaming `country` to `countryCode`
 * silently switched off "show State when country is US", and a duplicated
 * Address section followed the original's inputs.
 */

/** A reference's replacement, or `undefined` to leave it as it is. */
export type RefMap = (ref: string) => string | undefined;

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * `expression` with each field it reads passed through `map`: a bare
 * identifier that is not a property (`rates.country`) or a call (`sum(…)`),
 * and the argument of `$('…')`. Other strings are text and stay. A field
 * renamed to something that is not an identifier is read through `$()`.
 */
export function mapExpressionRefs(expression: string, map: RefMap): string {
  let out = '';
  let i = 0;
  const previousSignificant = () => out.trimEnd().slice(-1);
  const nextSignificant = (from: number) => expression.slice(from).trimStart()[0];
  while (i < expression.length) {
    const ch = expression[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      let end = i + 1;
      while (end < expression.length && expression[end] !== ch) end += expression[end] === '\\' ? 2 : 1;
      const literal = expression.slice(i, end + 1);
      const inDollar = /\$\s*\($/.test(out.trimEnd()) && nextSignificant(end + 1) === ')';
      const mapped = inDollar ? map(expression.slice(i + 1, end)) : undefined;
      out += mapped !== undefined ? `${ch}${mapped.replace(/[\\'"`]/g, '\\$&')}${ch}` : literal;
      i = end + 1;
    } else if (/[0-9]/.test(ch)) {
      // A number, exponent included, is never a name.
      const match = /^[0-9][0-9A-Za-z_.]*/.exec(expression.slice(i))!;
      out += match[0];
      i += match[0].length;
    } else if (/[A-Za-z_$]/.test(ch)) {
      const match = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(expression.slice(i))!;
      const name = match[0];
      const end = i + name.length;
      const isReference = previousSignificant() !== '.' && nextSignificant(end) !== '(';
      const mapped = isReference ? map(name) : undefined;
      out += mapped === undefined ? name : IDENTIFIER.test(mapped) ? mapped : `$('${mapped.replace(/[\\']/g, '\\$&')}')`;
      i = end;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

const mapWhen = (when: ConditionalWhen, map: RefMap): ConditionalWhen => {
  if (!when || typeof when !== 'object') return when;
  const field = typeof when.field === 'string' ? (map(when.field) ?? when.field) : when.field;
  const and = when.and?.map((nested) => mapWhen(nested, map));
  const or = when.or?.map((nested) => mapWhen(nested, map));
  return { ...when, field, ...(and ? { and } : {}), ...(or ? { or } : {}) };
};

const mapAction = (action: ConditionalAction | undefined, map: RefMap) =>
  action && typeof action.target === 'string' ? { ...action, target: map(action.target) ?? action.target } : action;

const mapList = (refs: string[] | undefined, map: RefMap) =>
  Array.isArray(refs) ? refs.map((ref) => (typeof ref === 'string' ? (map(ref) ?? ref) : ref)) : refs;

/** `field` with every reference it makes to other fields passed through `map`. Its children are left alone. */
export function mapFieldRefs(field: FieldDefinition, map: RefMap): FieldDefinition {
  const next: FieldDefinition = { ...field };
  if (Array.isArray(field.conditions)) {
    next.conditions = field.conditions.map((rule) =>
      rule && typeof rule === 'object'
        ? {
            ...rule,
            when: mapWhen(rule.when, map),
            then: mapAction(rule.then, map)!,
            ...(rule.else ? { else: mapAction(rule.else, map) } : {}),
          }
        : rule
    );
  }
  if (field.actions && typeof field.actions === 'object') {
    const actions: FieldActionsSpec = {};
    for (const [event, specs] of Object.entries(field.actions) as Array<[keyof FieldActionsSpec, FieldActionsSpec[keyof FieldActionsSpec]]>) {
      actions[event] = specs?.map((spec) => {
        const target = spec?.params?.targetField;
        return typeof target === 'string' && map(target) !== undefined
          ? { ...spec, params: { ...spec.params, targetField: map(target) } }
          : spec;
      });
    }
    next.actions = actions;
  }
  if (field.computed && typeof field.computed === 'object') {
    next.computed = {
      ...field.computed,
      ...(typeof field.computed.expression === 'string'
        ? { expression: mapExpressionRefs(field.computed.expression, map) }
        : {}),
      ...(field.computed.dependencies ? { dependencies: mapList(field.computed.dependencies, map) } : {}),
    };
  }
  if (field.dependencies) next.dependencies = mapList(field.dependencies, map);
  return next;
}

const ownsChildValues = (field: FieldDefinition) => Boolean(componentRegistry.get(field.type)?.ownsChildValues);

/** Whether an item template (through its layout containers) has a field named `name`, other than `exceptId`. */
function templateDefines(fields: FieldDefinition[], name: string, exceptId: string): boolean {
  return fields.some(
    (field) =>
      (field.name === name && field.id !== exceptId) ||
      (!ownsChildValues(field) && Array.isArray(field.children) && templateDefines(field.children, name, exceptId))
  );
}

/** The path of the nearest field above `fieldId` that holds item templates, or `null` at the top level. */
function enclosingTemplate(fields: FieldDefinition[], fieldId: string, path: number[] = []): number[] | null | undefined {
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i];
    if (field.id === fieldId) return null;
    if (!Array.isArray(field.children)) continue;
    const inner = enclosingTemplate(field.children, fieldId, [...path, i]);
    if (inner === undefined) continue;
    return inner ?? (ownsChildValues(field) ? [...path, i] : null);
  }
  return undefined;
}

/**
 * `fields` with references to the field `fieldId` by its old name, `from`,
 * now naming it `to`.
 *
 * A name is looked up in the field's own key space: the form, or the item
 * template it is in. So the rewrite covers that space, and the templates
 * inside it that have no field of that name of their own — an item's own
 * `country` is a different field from the form's — and nothing outside it.
 */
export function renameReferences(fields: FieldDefinition[], fieldId: string, from: string, to: string): FieldDefinition[] {
  const map: RefMap = (ref) => (ref === from ? to : undefined);
  const rewrite = (list: FieldDefinition[]): FieldDefinition[] =>
    list.map((field) => {
      const next = mapFieldRefs(field, map);
      if (!Array.isArray(field.children) || !field.children.length) return next;
      const shadowed = ownsChildValues(field) && templateDefines(field.children, from, fieldId);
      return shadowed ? next : { ...next, children: rewrite(field.children) };
    });

  const template = enclosingTemplate(fields, fieldId);
  if (template === undefined) return fields;
  if (template === null) return rewrite(fields);

  const within = (list: FieldDefinition[], path: number[]): FieldDefinition[] =>
    list.map((field, i) => {
      if (i !== path[0]) return field;
      return path.length === 1
        ? { ...field, children: rewrite(field.children ?? []) }
        : { ...field, children: within(field.children ?? [], path.slice(1)) };
    });
  return within(fields, template);
}

/**
 * `copy` — a duplicate of `original`, with new ids and names — with the
 * references its fields make to fields inside `original` pointing at their
 * copies instead. References to fields outside it are kept.
 */
export function pointCopyAtItself(original: FieldDefinition, copy: FieldDefinition): FieldDefinition {
  const renamed = new Map<string, string>();
  const pair = (from: FieldDefinition, to: FieldDefinition) => {
    renamed.set(from.id, to.id);
    if (from.name && to.name) renamed.set(from.name, to.name);
    from.children?.forEach((child, i) => to.children?.[i] && pair(child, to.children[i]));
  };
  pair(original, copy);
  const map: RefMap = (ref) => renamed.get(ref);
  const rewrite = (field: FieldDefinition): FieldDefinition => {
    const next = mapFieldRefs(field, map);
    return field.children?.length ? { ...next, children: field.children.map(rewrite) } : next;
  };
  return rewrite(copy);
}
