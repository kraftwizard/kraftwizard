import type { ConditionalAction, ConditionalRule, ConditionalWhen, FieldDefinition, FormSchema } from '../types/schema';

/**
 * Bringing schemas written for an older contract up to date.
 *
 * `schema.version` is the author's version of their form; nothing recorded
 * which version of *this library's* contract a schema was written against, so
 * there was no supported path for changing it. `formatVersion` records that,
 * and `migrateSchema` moves a schema forward one step at a time. The renderer
 * and the store apply it to every schema they are given.
 *
 * It also settles the current contract's alternative spellings into one, so
 * the store, the renderer and the designer all read the same thing.
 */

/** The schema contract this version of the library reads. */
export const SCHEMA_FORMAT_VERSION = 1;

/**
 * Type names an older README taught, which the registry never knew:
 * lookups are case-sensitive, so they rendered "Unknown field type".
 */
const RENAMED_TYPES: Record<string, string> = {
  multiSelect: 'multiselect',
  richText: 'richtext',
  dateTime: 'datetime',
};

/** Long-form operators the engine still accepts, written short. */
const RENAMED_OPERATORS: Record<string, ConditionalWhen['operator']> = {
  greaterThan: 'gt',
  lessThan: 'lt',
  greaterThanOrEquals: 'gte',
  lessThanOrEquals: 'lte',
};

function migrateWhen(when: ConditionalWhen): ConditionalWhen {
  if (!when || typeof when !== 'object') return when;
  const operator = RENAMED_OPERATORS[when.operator as string];
  const and = when.and?.map(migrateWhen);
  const or = when.or?.map(migrateWhen);
  const changed =
    operator !== undefined ||
    and?.some((item, i) => item !== when.and![i]) ||
    or?.some((item, i) => item !== when.or![i]);
  if (!changed) return when;
  return {
    ...when,
    ...(operator ? { operator } : {}),
    ...(and ? { and } : {}),
    ...(or ? { or } : {}),
  };
}

/** Deeper than any real form; a hostile tree stops here rather than overflowing the stack. */
const MAX_DEPTH = 64;

/**
 * A repeater's item template written to `props.fields`, as `RepeaterProps`
 * documents, moved to `children`. The repeater rendered it from there, but
 * the store compiled only `children`: a required field in such a template
 * was never validated, and the designer showed an empty repeater.
 */
function templatesAsChildren(fields: FieldDefinition[], depth = 0): FieldDefinition[] {
  if (depth >= MAX_DEPTH) return fields;
  let changed = false;
  const next = fields.map((field) => {
    if (!field || typeof field !== 'object') return field;
    let result = field;
    const props = field.props as Record<string, unknown> | undefined;
    if (field.type === 'repeater' && !field.children?.length && Array.isArray(props?.fields) && props.fields.length) {
      const { fields: template, ...rest } = props;
      result = { ...field, props: rest, children: template as FieldDefinition[] };
    }
    if (Array.isArray(result.children)) {
      const children = templatesAsChildren(result.children, depth + 1);
      if (children !== result.children) result = { ...result, children };
    }
    if (result !== field) changed = true;
    return result;
  });
  return changed ? next : fields;
}

const hasTarget = (action: unknown): action is ConditionalAction & { target: string } =>
  typeof action === 'object' && action !== null && typeof (action as ConditionalAction).target === 'string';

const withoutTarget = ({ target: _target, ...action }: ConditionalAction): ConditionalAction => action;

/**
 * Rule branches moved onto the field their `target` names.
 *
 * `ConditionalAction.target` is documented as the field a branch acts on —
 * "defaults to the current field" — but nothing read it: a rule on `country`
 * with `then: { action: 'hide', target: 'state' }` hid `country` itself.
 * Each branch naming another field moves onto that field, after its own
 * rules, so every reader — the store's validation, the renderer, `useField`
 * — evaluates a field's own rules and nothing else. A target is an id, else
 * a name. A branch naming the field it is on loses the redundant target; one
 * naming no field keeps it, acts on nothing, and `validateSchema` reports it.
 */
function rulesOnTheirTargets(fields: FieldDefinition[]): FieldDefinition[] {
  const byId = new Map<string, FieldDefinition>();
  const byName = new Map<string, FieldDefinition>();
  let targeted = false;
  const isTargeted = (rule: ConditionalRule) =>
    typeof rule === 'object' && rule !== null && (hasTarget(rule.then) || hasTarget(rule.else));
  const index = (list: FieldDefinition[], depth: number) => {
    if (depth >= MAX_DEPTH) return;
    for (const field of list) {
      if (!field || typeof field !== 'object' || typeof field.id !== 'string') continue;
      if (!byId.has(field.id)) byId.set(field.id, field);
      if (typeof field.name === 'string' && !byName.has(field.name)) byName.set(field.name, field);
      if (Array.isArray(field.conditions) && field.conditions.some(isTargeted)) targeted = true;
      if (Array.isArray(field.children)) index(field.children, depth + 1);
    }
  };
  index(fields, 0);
  if (!targeted) return fields;

  // The rules each field keeps, where they changed, and the branches
  // arriving at each field from others, in schema order.
  const kept = new Map<FieldDefinition, ConditionalRule[]>();
  const arriving = new Map<FieldDefinition, ConditionalRule[]>();
  const collect = (list: FieldDefinition[], depth: number) => {
    if (depth >= MAX_DEPTH) return;
    for (const field of list) {
      if (!field || typeof field !== 'object' || typeof field.id !== 'string') continue;
      if (Array.isArray(field.conditions) && field.conditions.some(isTargeted)) {
        const own: ConditionalRule[] = [];
        for (const rule of field.conditions) {
          if (!isTargeted(rule)) {
            own.push(rule);
            continue;
          }
          // Each branch goes to the field it acts on — this one, another, or
          // (naming no field) nowhere, which stays here with its target.
          const pieces = new Map<FieldDefinition | null, ConditionalRule>();
          for (const branch of ['then', 'else'] as const) {
            const action = rule[branch];
            if (!action) continue;
            const destination = hasTarget(action)
              ? (byId.get(action.target) ?? byName.get(action.target) ?? null)
              : field;
            const piece = pieces.get(destination) ?? ({ when: rule.when } as ConditionalRule);
            piece[branch] = destination === null ? action : withoutTarget(action);
            pieces.set(destination, piece);
          }
          for (const [destination, piece] of pieces) {
            if (destination === null || destination === field) own.push(piece);
            else arriving.set(destination, [...(arriving.get(destination) ?? []), piece]);
          }
        }
        kept.set(field, own);
      }
      if (Array.isArray(field.children)) collect(field.children, depth + 1);
    }
  };
  collect(fields, 0);

  const rebuild = (list: FieldDefinition[], depth: number): FieldDefinition[] => {
    if (depth >= MAX_DEPTH) return list;
    let changed = false;
    const next = list.map((field) => {
      if (!field || typeof field !== 'object') return field;
      const own = kept.get(field);
      const incoming = arriving.get(field);
      const children = Array.isArray(field.children) ? rebuild(field.children, depth + 1) : field.children;
      if (!own && !incoming && children === field.children) return field;
      changed = true;
      return {
        ...field,
        ...(own || incoming ? { conditions: [...(own ?? field.conditions ?? []), ...(incoming ?? [])] } : {}),
        ...(children !== field.children ? { children } : {}),
      };
    });
    return changed ? next : list;
  };
  return rebuild(fields, 0);
}

/** Format 0 (unversioned) → 1. */
function fieldsToFormat1(fields: FieldDefinition[], depth = 0): FieldDefinition[] {
  if (depth >= MAX_DEPTH) return fields;
  return fields.map((field) => {
    if (!field || typeof field !== 'object') return field;
    const type = RENAMED_TYPES[field.type] ?? field.type;
    const conditions = field.conditions?.map((rule) =>
      rule && typeof rule === 'object' && rule.when ? { ...rule, when: migrateWhen(rule.when) } : rule
    );
    const children = Array.isArray(field.children) ? fieldsToFormat1(field.children, depth + 1) : field.children;
    return {
      ...field,
      type,
      ...(conditions ? { conditions } : {}),
      ...(children ? { children } : {}),
    };
  });
}

/**
 * A copy of `schema` in the current contract, or `schema` itself when it
 * already is. `fromVersion` defaults to the schema's own `formatVersion`; a
 * schema without one is format 0.
 */
export function migrateSchema<T extends FormSchema>(schema: T, fromVersion?: number): T {
  if (!Array.isArray(schema.fields)) return schema;
  const from = fromVersion ?? schema.formatVersion ?? 0;
  let fields = from < 1 ? fieldsToFormat1(schema.fields) : schema.fields;
  fields = rulesOnTheirTargets(templatesAsChildren(fields));
  if (fields === schema.fields && from >= SCHEMA_FORMAT_VERSION) return schema;
  return { ...schema, fields, formatVersion: SCHEMA_FORMAT_VERSION };
}
