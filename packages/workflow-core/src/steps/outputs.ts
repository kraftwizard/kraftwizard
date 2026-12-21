/**
 * Typed outputs: a step's output schema for its settings, so the
 * editor's autocomplete knows Transform data's keys, a manual start's form
 * fields and a registered event's payload. A function of its own, so an
 * editor that doesn't ask for typed outputs doesn't load it.
 */
import { BUILT_IN_STEPS } from './manifests';
import type { StepRegistry } from './registry';
import type { DecisionField } from './decision-form';
import type { JsonSchema } from './types';

const lines = (text: unknown) => String(text ?? '').split('\n');

/** A manual start's output: its input names, and its form's fields typed by kind. */
function startOutput(s: Record<string, unknown>): JsonSchema {
  const fields = (Array.isArray((s.form as { fields?: unknown })?.fields) ? (s.form as { fields: DecisionField[] }).fields : []).filter((f) => f && typeof f.name === 'string');
  const properties: Record<string, JsonSchema> = Object.fromEntries(lines(s.inputs).map((n) => [n.trim(), {}]).filter(([n]) => n));
  for (const f of fields) {
    const options = (f.props?.options ?? []).map((o) => (typeof o === 'string' ? o : o.value));
    properties[f.name] = { type: f.type === 'number' ? 'number' : f.type === 'checkbox' ? 'boolean' : 'string', ...(options.length ? { enum: options } : {}) };
  }
  const required = fields.filter((f) => f.props?.required).map((f) => f.name);
  return { type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: true };
}

/** Transform data's output: a property per key, a number or yes/no where the value is one, text where it mixes text and values. */
function transformOutput(s: Record<string, unknown>): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  for (const line of lines(s.mapping)) {
    const colon = line.indexOf(':');
    const key = line.slice(0, colon).trim();
    const v = line.slice(colon + 1).trim();
    if (colon < 0 || !key) continue;
    properties[key] = /^-?\d+(\.\d+)?$/.test(v) ? { type: 'number' } : /^(true|false)$/.test(v) ? { type: 'boolean' } : /^\{\{[^]*\}\}$/.test(v) && v.indexOf('{{', 2) < 0 ? {} : { type: 'string' };
  }
  return { type: 'object', properties, required: Object.keys(properties) };
}

/** The built-in steps whose output their settings shape. */
const OUTPUT_FOR: Record<string, (settings: Record<string, unknown>) => JsonSchema> = { 'trigger.manual': startOutput, 'util.transform': transformOutput };

/**
 * A step's output for its settings, for downstream autocomplete:
 * the manifest's `outputFor`, a built-in's own, an App event trigger's with
 * the payload its event registered, or else the manifest's `output`.
 */
export function outputOf(registry: StepRegistry, type: string, settings: Record<string, unknown> = {}): JsonSchema | undefined {
  const m = registry.get(type);
  if (!m) return undefined;
  const e = type === 'trigger.event' ? registry.event(String(settings.event)) : undefined;
  if (e) return { ...m.output, properties: { ...m.output.properties, payload: e.payload } };
  const own = m.outputFor ?? (BUILT_IN_STEPS.includes(m) ? OUTPUT_FOR[type] : undefined);
  return own ? own(settings) : m.output;
}
