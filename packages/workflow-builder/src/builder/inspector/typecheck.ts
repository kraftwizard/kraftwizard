/**
 * Checks of `{{ }}` references against the output schemas steps declare
 *: a path a step's output doesn't have renders empty, and a
 * number or yes/no setting mapped from an output of another type gets text,
 * so each is a warning. Loaded after the editor, with the first check that
 * needs it; until then the editor has only workflow-core's checks.
 */
import { templatePaths } from '@kraftwizard/expressions';
import { ancestors, indexGraph, type JsonSchema, type StepRegistry, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import type { EditorIssue } from '../../editor/store';
import { outputSchemaOf, type FormSchemas } from './data';

type Kind = 'string' | 'number' | 'boolean' | 'array' | 'object' | 'null';
/** The names the editor already gives these types, as `type.<name>`. */
const NAMES: Record<Kind, string> = { string: 'text', number: 'number', boolean: 'yesno', array: 'list', object: 'object', null: 'empty' };
const KINDS: Record<string, Kind> = { string: 'string', number: 'number', integer: 'number', boolean: 'boolean', array: 'array', object: 'object', null: 'null' };
/** What a setting takes, where it's more than text: its field type's, or a few settings' own. */
const WANTS: Record<string, Kind> = { number: 'number', switch: 'boolean', checkbox: 'boolean' };
const SETTING_WANTS: Record<string, Kind> = { 'logic.loop.items': 'array' };

const kindsOf = (s: JsonSchema | undefined): Kind[] => {
  const t = s?.type;
  return (t === undefined ? [] : Array.isArray(t) ? t : [t]).map((x) => KINDS[x]).filter(Boolean);
};
/** Whether a schema says which keys it has, so a missing one is a mistake rather than data the schema leaves open. */
const closed = (s: JsonSchema) => !!s.properties && !s.additionalProperties;

/** Where a path leads in a schema: the schema at its end, the segment the schema doesn't have, or nothing known. */
function follow(schema: JsonSchema | undefined, segments: string[]): { at?: JsonSchema; missing?: string } {
  let s = schema;
  for (const seg of segments) {
    if (!s) return {};
    const kinds = kindsOf(s);
    if (kinds.includes('array') && /^\d+$/.test(seg)) s = s.items;
    else if (kinds.includes('array') && seg === 'length') s = { type: 'number' };
    else if (s.properties && Object.prototype.hasOwnProperty.call(s.properties, seg)) s = s.properties[seg];
    else if (closed(s) && (kinds.length === 0 || kinds.includes('object'))) return { missing: seg };
    else return {};
  }
  return { at: s };
}

/** Warnings for references a step's output schema rules out, and for whole-value mappings of the wrong type. */
export function typeIssues(def: WorkflowDefinition, registry: StepRegistry, formSchema?: FormSchemas, t?: (key: string, vars: Record<string, string>, fallback: string) => string): EditorIssue[] {
  const say = t ?? ((_k: string, vars: Record<string, string>, fallback: string) => fallback.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m));
  const index = indexGraph(def);
  const out: EditorIssue[] = [];
  for (const n of def.nodes) {
    const m = registry.get(n.type);
    if (!m) continue;
    const before = ancestors(def, n.id, index);
    for (const f of m.settings) {
      const v = n.settings?.[f.name];
      if (typeof v !== 'string' || !v.includes('{{')) continue;
      const label = String(f.props?.label ?? f.name);
      for (const path of templatePaths(v)) {
        const [root, ...rest] = path.split('.');
        const from = before.has(root) ? index.byId.get(root) : undefined;
        if (!from || !rest.length) continue;
        const r = follow(outputSchemaOf(from, registry, formSchema), rest);
        if (r.missing)
          out.push({
            code: 'ref.path',
            level: 'warning',
            nodeId: n.id,
            field: f.name,
            message: say('chk.path', { path, name: from.name ?? root, key: r.missing }, '{path} is always empty: “{name}” has no “{key}”'),
          });
      }
      // A setting that is exactly one reference keeps the value's type (MAP-02), so the type has to fit.
      const whole = /^\{\{\s*([\w$]+(?:\.[\w$]+)+)\s*\}\}$/.exec(v.trim());
      const want = SETTING_WANTS[`${n.type}.${f.name}`] ?? WANTS[f.type];
      if (!whole || !want) continue;
      const [root, ...rest] = whole[1].split('.');
      const from = before.has(root) ? index.byId.get(root) : undefined;
      const got = from ? kindsOf(follow(outputSchemaOf(from, registry, formSchema), rest).at) : [];
      if (!got.length || got.includes(want)) continue;
      out.push({
        code: 'type.mismatch',
        level: 'warning',
        nodeId: n.id,
        field: f.name,
        message: say('chk.type', { path: whole[1], got: say(`type.${NAMES[got[0]]}`, {}, NAMES[got[0]]), label, want: say(`type.${NAMES[want]}`, {}, NAMES[want]) }, '{path} is {got}, but “{label}” takes {want}'),
      });
    }
  }
  return out;
}
