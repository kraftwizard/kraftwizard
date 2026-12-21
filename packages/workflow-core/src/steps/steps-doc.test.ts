/**
 * `spec/steps.md` is generated from the manifests, so the spec can't drift
 * from the code. `npm run spec:steps` rewrites it; otherwise this fails when
 * they differ.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { BUILT_IN_STEPS } from './manifests';
import { portsOf, type JsonSchema, type StepManifest } from './types';

const FILE = new URL('../../spec/steps.md', import.meta.url);

const typeOf = (s: JsonSchema): string => {
  if (Array.isArray(s.type)) return s.type.join(' or ');
  if (s.type === 'array') return `list of ${s.items ? typeOf(s.items) : 'values'}`;
  if (s.enum) return s.enum.map((v) => `\`${String(v)}\``).join(' / ');
  return s.type ?? 'any';
};

function outputRows(schema: JsonSchema, prefix = ''): string[] {
  if (schema.type !== 'object' || !schema.properties) {
    return [`| \`${prefix || '(the output)'}\` | ${typeOf(schema)} | ${schema.description ?? ''} |`];
  }
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties).flatMap(([key, s]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    const row = `| \`${path}\`${required.has(key) ? '' : ' (optional)'} | ${typeOf(s)} | ${(s.description ?? '').replace(/\|/g, '\\|')} |`;
    return s.type === 'object' && s.properties ? [row, ...outputRows(s, path).slice(0)] : [row];
  });
}

function section(m: StepManifest): string {
  const ports = portsOf(m, { cases: 'case A\ncase B' });
  const flags = [
    m.trigger && 'trigger',
    m.wait && `waits (${m.wait})`,
    m.external && 'external: dry runs return sample output',
    m.partner && 'runs through the connector partner adapter',
  ].filter(Boolean);
  const settings = m.settings.map((f) => {
    const options = (f.props.options ?? []).map((o) => `\`${typeof o === 'string' ? o : o.value}\``).join(', ');
    const notes = [
      f.props.required && 'required',
      f.defaultValue !== undefined && `default \`${JSON.stringify(f.defaultValue)}\``,
      options && `one of ${options}`,
      f.source && `options from the host’s \`${f.source}\` source`,
      f.connection && `a \`${f.connection}\` connection ID`,
      (f.template ?? ['text', 'textarea', 'code', 'number'].includes(f.type)) && 'accepts `{{ }}`',
      (f.props.min !== undefined || f.props.max !== undefined) && `${f.props.min ?? ''}–${f.props.max ?? ''}`,
    ].filter(Boolean);
    return `| \`${f.name}\` | ${f.type} | ${f.props.label} | ${notes.join('; ')} |`;
  });
  return [
    `### \`${m.type}\` — ${m.label}`,
    '',
    `${m.description}${flags.length ? ` *(${flags.join('; ')})*` : ''}`,
    '',
    `Outputs: ${ports.length ? ports.map((p) => `\`${p.id}\`${p.label ? ` (${p.label})` : ''}`).join(', ') : 'none — the run ends here'}${typeof m.ports === 'function' ? ' — one per case line, as `case0`, `case1`…, plus `default`' : ''}.`,
    '',
    '| Setting | Field | Label | Notes |',
    '|---|---|---|---|',
    ...settings,
    '',
    '| Output | Type | Notes |',
    '|---|---|---|',
    ...outputRows(m.output),
    '',
  ].join('\n');
}

export function stepsDoc(): string {
  const groups = [...new Set(BUILT_IN_STEPS.map((m) => m.group))];
  return [
    '# Built-in steps',
    '',
    '<!-- Generated from src/steps/manifests.ts by `npm run spec:steps`. Do not edit by hand. -->',
    '',
    `The ${BUILT_IN_STEPS.length} built-in steps (Q1): what each one’s settings hold, and what its output holds as \`{{<stepId>.<path>}}\`. Every manifest is version 1.`,
    '',
    ...groups.flatMap((g) => [`## ${g}`, '', ...BUILT_IN_STEPS.filter((m) => m.group === g).map(section)]),
  ].join('\n');
}

describe('spec/steps.md', () => {
  it('matches the manifests', () => {
    const doc = stepsDoc();
    if (process.env.UPDATE_SPEC) writeFileSync(FILE, doc);
    expect(readFileSync(FILE, 'utf8')).toBe(doc);
  });

  it('lists the 28 v1 steps and the ones added since, with unique types and labelled settings', () => {
    const added = ['logic.while', 'flow.subworkflow', 'mcp.call'];
    expect(BUILT_IN_STEPS).toHaveLength(28 + added.length);
    expect(new Set(BUILT_IN_STEPS.map((m) => m.type)).size).toBe(BUILT_IN_STEPS.length);
    for (const type of added) expect(BUILT_IN_STEPS.some((m) => m.type === type), type).toBe(true);
    for (const m of BUILT_IN_STEPS) {
      expect(new Set(m.settings.map((f) => f.name)).size, m.type).toBe(m.settings.length);
      for (const f of m.settings) expect(f.props.label, `${m.type}.${f.name}`).toBeTruthy();
      expect(m.output.type, m.type).toBeTruthy();
    }
  });
});
