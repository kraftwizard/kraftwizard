/**
 * The format freeze's guard (G-41): what the format promises — every path in
 * schema.json with its type, enums and requirements, the `requires` feature
 * names, the issue codes, and the built-in step types and their settings —
 * against the snapshot in spec/format-snapshot.json. The format may only
 * grow: removing or narrowing anything fails, and so does anything new until
 * the snapshot is updated on purpose (`KW_UPDATE_SNAPSHOT=1`), so a change to
 * the format is never an accident.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FEATURES } from './features';
import { createStepRegistry } from '../steps/registry';

const here = (p: string) => new URL(p, import.meta.url);
const SNAPSHOT = here('../../spec/format-snapshot.json');

type Node = Record<string, unknown>;

/** Each schema path, with what it allows. */
function paths(schema: Node, at = '', out: Record<string, string> = {}): Record<string, string> {
  const facts = ['type', 'enum', 'const', 'required', 'minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'additionalProperties'].filter((k) => k in schema).map((k) => `${k}=${JSON.stringify(schema[k])}`);
  out[at || '/'] = facts.join(' ');
  for (const key of ['properties', '$defs', 'patternProperties'] as const) {
    for (const [name, child] of Object.entries((schema[key] as Record<string, Node>) ?? {})) paths(child, `${at}/${key}/${name}`, out);
  }
  for (const key of ['items', 'additionalProperties', 'not'] as const) if (schema[key] && typeof schema[key] === 'object') paths(schema[key] as Node, `${at}/${key}`, out);
  for (const key of ['oneOf', 'anyOf', 'allOf'] as const) ((schema[key] as Node[]) ?? []).forEach((child, i) => paths(child, `${at}/${key}/${i}`, out));
  return out;
}

function current() {
  const schema = JSON.parse(readFileSync(here('../../schema.json'), 'utf8')) as Node;
  const types = readFileSync(here('./types.ts'), 'utf8');
  const union = types.slice(types.indexOf('export type IssueCode ='), types.indexOf('\nexport ', types.indexOf('export type IssueCode =')));
  const codes = [...union.matchAll(/^\s*\| '([^']+)'/gm)].map((m) => m[1]).sort();
  const steps: Record<string, { version: number; settings: string[] }> = Object.fromEntries(
    createStepRegistry()
      .list()
      .map((m): [string, { version: number; settings: string[] }] => [m.type, { version: m.version, settings: m.settings.map((f) => `${f.name}:${f.type}`).sort() }])
      .sort(([a], [b]) => a.localeCompare(b))
  );
  return { schema: paths(schema), features: Object.keys(FEATURES).sort(), issueCodes: codes, steps };
}

describe('the format snapshot (G-41)', () => {
  it('keeps everything the format promised, and changes only on purpose', () => {
    const now = current();
    if (process.env.KW_UPDATE_SNAPSHOT === '1' || !existsSync(SNAPSHOT)) writeFileSync(SNAPSHOT, `${JSON.stringify(now, null, 2)}\n`);
    const before = JSON.parse(readFileSync(SNAPSHOT, 'utf8')) as ReturnType<typeof current>;
    // Nothing goes away or changes meaning: the format may only grow.
    const gone = [
      ...Object.entries(before.schema).filter(([p, facts]) => now.schema[p] !== facts).map(([p, facts]) => `schema ${p}: was “${facts}”, now “${now.schema[p] ?? 'gone'}”`),
      ...before.features.filter((f) => !now.features.includes(f)).map((f) => `feature ${f} is gone`),
      ...before.issueCodes.filter((c) => !now.issueCodes.includes(c)).map((c) => `issue code ${c} is gone`),
      ...Object.entries(before.steps).flatMap(([type, s]) => {
        const n = now.steps[type];
        if (!n) return [`step ${type} is gone`];
        return [...(n.version < s.version ? [`step ${type}'s version went down`] : []), ...s.settings.filter((f) => !n.settings.includes(f)).map((f) => `step ${type} lost setting ${f}`)];
      }),
    ];
    expect(gone, 'The format may only grow (spec/reserved.md)').toEqual([]);
    // Anything new is a format change: update the snapshot with KW_UPDATE_SNAPSHOT=1, with its spec, schema, codes and fixtures.
    expect(now, 'The format grew: run with KW_UPDATE_SNAPSHOT=1 and commit spec/format-snapshot.json with the change').toEqual(before);
  });
});
