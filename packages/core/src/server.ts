/**
 * @kraftwizard/forms-core/server — the parts of core that run anywhere: checking,
 * upgrading and walking a schema, the URL guards, and the form's own logic —
 * conditions, computed values and the bounded pattern test. To check a whole
 * submission as the form does, `validateValues` is in its own entry,
 * `@kraftwizard/forms-core/server/validate`: it carries the form store, and a
 * server that only checks schemas need not.
 *
 * The main entry carries `"use client"`, as every component needs it; in a
 * Next.js Server Component, Server Action or route handler that makes even a
 * pure function such as `validateSchema` a client reference that cannot be
 * called. This entry has no directive and imports no React.
 *
 * ```ts
 * // app/api/forms/route.ts
 * import { validateSchema, migrateSchema } from '@kraftwizard/forms-core/server';
 * ```
 */
export { isFormSchema, isFieldList } from './utils/schemaShape';
export { validateSchema } from './utils/validateSchema';
export type { SchemaIssue, SchemaIssueCode, SchemaValidation, ValidateSchemaOptions } from './utils/validateSchema';
export { migrateSchema, SCHEMA_FORMAT_VERSION } from './utils/migrateSchema';
export { safeUrl, safeRel, safeImageSrc, DEFAULT_URL_SCHEMES } from './security/url';
export { getFieldKey, walkFields, walkValueFields, buildRefToKeyMap } from './utils/fieldKey';
export type { ValueFieldLookup } from './utils/fieldKey';
export { normalizeOptions } from './utils/options';
// What a table's footer and headers show, for a server that writes its answers out.
export { tableHeaderRows, tableTotal, type TableColumn } from './utils/tableColumns';

// The form's logic, as the renderer and the store apply it. A server that
// re-checks a submission needs it: a `required` field a rule hides was never
// asked for, and a value a computed field or a `setValue` rule holds is the
// form's, not the user's. Conditions name fields by `id` or `name`; resolve
// them to value keys with `buildRefToKeyMap`.
export { evaluateFieldConditions } from './engine/conditionalEngine';
export type { ConditionResult, RefResolver } from './engine/conditionalEngine';
export { resolveFieldState } from './engine/effectiveField';
export type { FieldState } from './engine/effectiveField';
export {
  computedValue,
  evaluateExpression,
  setExpressionEvaluator,
  hasExpressionEvaluator,
} from './engine/computedEngine';
export type { ComputedContext, ExpressionEvaluator } from './engine/computedEngine';
export {
  testPattern,
  compilePattern,
  patternProblem,
  describePatternProblem,
  setPatternEngine,
  MAX_PATTERN_INPUT,
} from './utils/safePattern';
export type { PatternEngine, PatternProblem } from './utils/safePattern';

// The sensitive-field rule the renderer applies to unfinished responses
// (`onPartial`), for a server to apply again to what it receives.
export { stripSensitiveValues, isSensitiveField, builtInValueTypes, valueTypeOf } from './utils/sensitiveValues';
export type { StripSensitiveOptions, ValueTypeLookup, ValueTypeShape } from './utils/sensitiveValues';
export type { FormSchema, FieldDefinition, FieldOption, ValidationRule, ConditionalRule } from './types/schema';
