/**
 * Sample outputs for dry runs: built from a manifest's output schema
 * so mapping and logic downstream run for real against plausible data.
 */
import type { JsonSchema } from '../steps/types';

const SAMPLE_STRINGS: Record<string, string> = {
  id: 'sample_01',
  messageId: '<sample-01@mail.example>',
  url: 'https://example.com/sample',
  permalink: 'https://example.com/sample',
  channel: '#general',
  ts: '1700000000.000100',
  summary: 'A one-line summary of the input.',
  statusText: 'OK',
  range: 'Sheet1!A2:D2',
  decision: 'approved',
  by: 'sample.approver@example.com',
};

/**
 * A plausible value for a JSON Schema, for dry-run outputs: the first
 * enum value, a sample string, number or date, or an object or one-item list
 * of samples.
 */
export function sampleFromSchema(schema: JsonSchema | undefined, key = '', depth = 0): unknown {
  if (!schema || depth > 6) return null;
  if (schema.enum?.length) return schema.enum[0];
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== 'null') : schema.type;
  switch (type) {
    case 'object': {
      const out: Record<string, unknown> = {};
      for (const [k, s] of Object.entries(schema.properties ?? {})) out[k] = sampleFromSchema(s, k, depth + 1);
      return out;
    }
    case 'array':
      return schema.items ? [sampleFromSchema(schema.items, key, depth + 1)] : [];
    case 'string':
      if (schema.format === 'date-time') return new Date(Date.UTC(2026, 0, 1, 9)).toISOString();
      return SAMPLE_STRINGS[key] ?? `sample ${key || 'text'}`;
    case 'number':
    case 'integer':
      return key === 'status' ? 200 : key === 'tokens' ? 120 : 1;
    case 'boolean':
      return true;
    default:
      return null;
  }
}
