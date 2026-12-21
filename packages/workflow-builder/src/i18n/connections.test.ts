import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AUTH_SCHEMES, BUILT_IN_CONNECTIONS } from '@kraftwizard/workflow-core';
import { strings as en } from './connections/en';

describe('New connection strings (CON-03)', () => {
  it('names every auth scheme, its fields and their choices, and every built-in connection type, in English', () => {
    const want = [
      ...AUTH_SCHEMES.map((s) => `auth.scheme.${s.id}`),
      ...AUTH_SCHEMES.flatMap((s) => s.fields.flatMap((f) => [`auth.${f.name}`, ...(f.props.helperText ? [`auth.${f.name}.help`] : []), ...(f.props.options ?? []).map((o) => `auth.${f.name}.opt.${typeof o === 'string' ? o : o.value}`)])),
      ...BUILT_IN_CONNECTIONS.map((c) => `connd.type.${c.type}`),
    ];
    expect([...new Set(want)].filter((k) => !en[k])).toEqual([]);
  });

  it('has every string in every language, with the same placeholders, and marks the machine drafts', async () => {
    const vars = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((v) => !/^[Ww]orkflows?$/.test(v)))].sort();
    for (const code of ['es', 'fr', 'de', 'pt-BR', 'ar', 'he']) {
      const pack = ((await import(`./connections/${code}.ts`)) as { strings: Record<string, string> }).strings;
      expect(Object.keys(pack).sort(), code).toEqual(Object.keys(en).sort());
      for (const [k, s] of Object.entries(en)) expect(vars(pack[k]), `${code} ${k}`).toEqual(vars(s));
      expect(readFileSync(join(import.meta.dirname, `connections/${code}.ts`), 'utf8').includes('Machine draft'), code).toBe(code !== 'es');
    }
  });
});
