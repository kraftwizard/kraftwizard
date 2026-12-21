import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { errorText, loadErrorStrings, makeTranslate, type Locale } from '.';
import { strings as en } from './errors/en';

const CORE = join(import.meta.dirname, '../../../workflow-core/src');
/** Where the runtime and the steps throw: the engine and its handlers, the built-in, outbound, MCP, partner and code steps. */
const DIRS = ['runtime', 'steps', 'steps-external', 'mcp', 'partners', 'sandbox'];
/** Codes that never reach a run or a person: the readiness check's warnings, and the DNS error the HTTP step turns into `http.network`. */
const NOT_RUN_ERRORS = new Set(['sweep.stale', 'sweep.unsupported', 'ENOTFOUND']);
/** A problem inside `definition.invalid`, shown by its issue string (`issue.<code>`), not as a run error. */
NOT_RUN_ERRORS.add('feature.unsupported');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.ts$/.test(f) && !/\.(test|fixture)\.ts$/.test(f) ? [p] : [];
  });
}

const CODE = /^[a-z]+(\.[A-Za-z_*]+)+$/;
/**
 * Every error code workflow-core's runtime and steps can put on a run, an
 * attempt or a thrown error: `code:` values (with each literal of a
 * conditional one), a `LimitError`'s or `TokenError`'s code, the classes'
 * own `code`, and `prefix.${…}` codes made at run time, as `prefix.*`.
 */
function thrownCodes(): Set<string> {
  const out = new Set<string>();
  const add = (c: string) => CODE.test(c) && !NOT_RUN_ERRORS.has(c) && out.add(c);
  for (const f of DIRS.flatMap((d) => files(join(CORE, d)))) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\bcode: ([^,}\n]+)/g)) {
      for (const q of m[1].matchAll(/'([^']+)'/g)) add(q[1]);
    }
    // A value, not the type `limit.${string}`.
    for (const m of src.matchAll(/\bcode: `([a-z]+)\.\$\{(?!string\})/g)) add(`${m[1]}.*`);
    for (const m of src.matchAll(/new LimitError\([^\n]*?, '(limit\.\w+)'\)/g)) add(m[1]);
    for (const m of src.matchAll(/new TokenError\('(token\.\w+)'/g)) add(m[1]);
    for (const m of src.matchAll(/readonly code(?:: [^=;]+)? = '([^']+)'/g)) add(m[1]);
    for (const m of src.matchAll(/readonly code: ((?:'[^']+' \| )*'[^']+');/g)) for (const q of m[1].matchAll(/'([^']+)'/g)) add(q[1]);
    for (const m of src.matchAll(/\?\? '(step\.\w+)', (?:true|false)/g)) add(m[1]);
  }
  return out;
}

describe('run error strings (EMB-21)', () => {
  it('has an English string for every code the runtime and the steps throw', () => {
    const codes = thrownCodes();
    // The scan itself still finds them: a code in each family.
    for (const c of ['limit.loopItems', 'step.fatal', 'step.retryable', 'token.expired', 'input.invalid', 'quota.exceeded', 'http.*', 'slack.*', 'code.timeout', 'run.ended', 'run.failed']) expect(codes, c).toContain(c);
    const missing = [...codes].filter((c) => !en[`err.${c}`] && !en[`err.${c.slice(0, c.indexOf('.'))}.*`]);
    expect(missing).toEqual([]);
  });

  it('has every string in every language, with the same placeholders, and marks the machine drafts', async () => {
    // The {workflow} term may be left out or change case where the sentence reads better.
    const vars = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((v) => !/^[Ww]orkflows?$/.test(v)))].sort();
    for (const code of ['es', 'fr', 'de', 'pt-BR', 'ar', 'he']) {
      const pack = ((await import(`./errors/${code}.ts`)) as { strings: Record<string, string> }).strings;
      expect(Object.keys(pack).sort(), code).toEqual(Object.keys(en).sort());
      for (const [k, s] of Object.entries(en)) expect(vars(pack[k]), `${code} ${k}`).toEqual(vars(s));
      const source = readFileSync(join(import.meta.dirname, `errors/${code}.ts`), 'utf8');
      expect(source.includes('Machine draft'), code).toBe(code !== 'es');
    }
  });

  it('shows an error by its code once the strings load, and its message until then or without a string', async () => {
    const before = makeTranslate('fr');
    expect(errorText(before, { code: 'http.redirects', message: 'Too many redirects' }).text).toBe('Too many redirects');
    await loadErrorStrings('fr');
    const t = makeTranslate('fr');
    expect(errorText(t, { code: 'http.redirects', message: 'Too many redirects' })).toEqual({ text: 'Trop de redirections' });
    // A code with no string, and no code at all: the message.
    expect(errorText(t, { code: 'orbit.down', message: 'Orbit is down' }).text).toBe('Orbit is down');
    expect(errorText(t, { message: 'Something broke' }).text).toBe('Something broke');
    // An undotted code isn't looked up: `err.retry` is the editor's Retry button.
    expect(errorText(t, { code: 'retry', message: 'Try later' }).text).toBe('Try later');
  });

  it('keeps the details the message gives where the string uses them', async () => {
    await loadErrorStrings('es');
    const t = makeTranslate('es');
    expect(errorText(t, { code: 'limit.loopItems', message: 'The list has 1200 items; this For each takes at most 1000 (its cap, up to limits.loopItems)' }).text).toBe(
      'La lista tiene 1200 elementos; este Para cada admite 1000 como máximo'
    );
    // A code made at run time, from its prefix's string.
    expect(errorText(t, { code: 'http.404', message: 'api.example.com answered 404 Not Found' })).toEqual({ text: 'api.example.com respondió 404', detail: 'api.example.com answered 404 Not Found' });
  });

  it('keeps the message beside the translation when it says more, and as it is when the string can’t use it', async () => {
    await loadErrorStrings('de');
    const de = makeTranslate('de' as Locale);
    expect(errorText(de, { code: 'step.template', message: 'A setting couldn’t be worked out: x is not defined' })).toEqual({
      text: 'Eine Einstellung konnte nicht berechnet werden',
      detail: 'A setting couldn’t be worked out: x is not defined',
    });
    // The End step's own message is the author's; only the runtime's default is translated.
    expect(errorText(de, { code: 'run.ended', message: 'Lead was a duplicate' }).text).toBe('Lead was a duplicate');
    expect(errorText(de, { code: 'run.ended', message: 'Ended as failed' }).text).toBe('Als fehlgeschlagen beendet');
    // A message that no longer gives the detail the string needs.
    expect(errorText(de, { code: 'limit.loopItems', message: 'Too many items' }).text).toBe('Too many items');
    // In English the fuller message is the text.
    await loadErrorStrings('en');
    expect(errorText(makeTranslate('en'), { code: 'step.template', message: 'A setting couldn’t be worked out: x is not defined' })).toEqual({ text: 'A setting couldn’t be worked out: x is not defined' });
  });

  it('lets a host override a code’s string', async () => {
    await loadErrorStrings('en');
    const t = makeTranslate('en', { 'err.email.to': 'Add someone to send to' });
    expect(errorText(t, { code: 'email.to', message: 'There’s no one to send to' }).text).toBe('Add someone to send to');
  });
});
