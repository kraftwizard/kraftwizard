/**
 * Checks a value against a step's output schema: the JSON Schema subset the
 * manifests use (type, properties, required, items, enum,
 * additionalProperties). Used where a person enters an output by hand —
 * skipping a failed step — so later steps get the shape they read.
 */
import type { JsonSchema } from './types';

const typeOf = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const fits = (t: string, v: unknown) => t === typeOf(v) || (t === 'number' && typeof v === 'number') || (t === 'integer' && Number.isInteger(v));

/** Where and why `value` doesn't fit `schema`, as `path: message`; empty when it fits. */
export function schemaIssues(schema: JsonSchema | undefined, value: unknown, path = ''): string[] {
  if (!schema) return [];
  const at = path || 'output';
  const types = schema.type === undefined ? [] : Array.isArray(schema.type) ? schema.type : [schema.type];
  if (types.length && !types.some((t) => fits(t, value))) return [`${at}: should be ${types.join(' or ')}, not ${typeOf(value)}`];
  if (schema.enum && !schema.enum.some((e) => e === value)) return [`${at}: should be one of ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}`];
  const issues: string[] = [];
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    for (const key of schema.required ?? []) if (!Object.prototype.hasOwnProperty.call(obj, key)) issues.push(`${path ? `${path}.` : ''}${key}: is required`);
    for (const [key, v] of Object.entries(obj)) {
      const sub = schema.properties?.[key];
      if (sub) issues.push(...schemaIssues(sub, v, path ? `${path}.${key}` : key));
      else if (schema.additionalProperties === false) issues.push(`${path ? `${path}.` : ''}${key}: isn’t part of this step’s output`);
      else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') issues.push(...schemaIssues(schema.additionalProperties, v, path ? `${path}.${key}` : key));
    }
  }
  if (Array.isArray(value) && schema.items) value.forEach((v, i) => issues.push(...schemaIssues(schema.items, v, `${at}[${i}]`)));
  return issues;
}
