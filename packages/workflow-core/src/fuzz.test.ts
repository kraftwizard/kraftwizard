/**
 * Fuzz and property tests (TRU-03): the expression interpreter and template
 * parser, migrations and validation, and webhook verification, against
 * random input and a corpus of known escape classes — n8n's `with` bypass,
 * prototype pollution, and names inherited from `Object.prototype` such as
 * `constructor` and `valueOf`, which must stay unreachable.
 *
 * Every run uses a time-boxed number of cases; set `KW_FUZZ_RUNS` higher for
 * the nightly run (e.g. `KW_FUZZ_RUNS=20000 npx vitest run src/fuzz.test.ts`).
 */
import { describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { ExpressionError, renderTemplate, templateValue, evaluatePipeline, workflowFunctions } from '@kraftwizard/expressions';
import { migrate, FormatVersionError } from './format/migrate';
import { validate } from './format/validate';
import { canonicalJson } from './format/hash';
import { signWebhook, verifyWebhook } from './runtime/webhooks';

const RUNS = Number(process.env.KW_FUZZ_RUNS ?? 300);
const opts = { numRuns: RUNS };
// A nightly run of 100,000 cases takes several seconds per property.
vi.setConfig({ testTimeout: Math.max(5_000, RUNS) });

/** Values an expression must never be able to reach. */
const isDangerous = (v: unknown) => v === Function || v === Object || v === Object.prototype || v === Function.prototype || v === eval || (typeof v === 'function' && !Object.values(workflowFunctions).includes(v as never));

const scope = () => ({ form: { name: 'Ada', email: 'ada@example.com', tags: ['a', 'b'] }, vars: { n: 2 }, item: null });

/** Known escape attempts, from other expression engines' advisories and our own review (SEC-07). */
const ESCAPES = [
  'constructor',
  'form.constructor',
  'form.constructor.constructor',
  "form.constructor.constructor('return process')()",
  "form['constructor']['constructor']('return 1')()",
  '__proto__',
  'form.__proto__',
  "form['__proto__']",
  'form.__proto__.polluted = 1',
  'valueOf',
  'form.valueOf',
  'form.toString.call',
  'form.hasOwnProperty',
  'form.tags.map.constructor',
  "form.tags['constructor']",
  'this',
  'this.constructor',
  'globalThis',
  'process',
  'require',
  'window',
  'Function',
  "Function('return this')()",
  'eval',
  "eval('1')",
  'with (form) { constructor }',
  '(() => 1)()',
  'new Date()',
  'import("fs")',
  '`${form.constructor}`',
  'form.tags.__defineGetter__',
  'Object.prototype',
  'Object.assign(form, {})',
];

function attempt(fn: () => unknown): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: fn() };
  } catch (e) {
    // Bad input must fail as an ExpressionError, never as anything else.
    expect(e).toBeInstanceOf(ExpressionError);
    return { ok: false };
  }
}

describe('expressions and templates (TRU-03)', () => {
  it('keep every known escape out of reach', () => {
    for (const source of ESCAPES) {
      const r = attempt(() => evaluatePipeline(source, { scope: scope() }));
      if (r.ok) expect(isDangerous(r.value), source).toBe(false);
      const t = attempt(() => templateValue(`{{ ${source} }}`, { scope: scope() }));
      if (t.ok) expect(isDangerous(t.value), source).toBe(false);
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty('polluted');
  });

  it('never throw anything but ExpressionError, never reach dangerous values and never pollute prototypes, on random expressions', () => {
    const atom = fc.constantFrom('form', 'vars', 'item', 'constructor', '__proto__', 'prototype', 'valueOf', 'toString', 'name', 'tags', 'length', '0', '1', "'x'", '"y"', 'true', 'null', 'upper', 'domain', 'coalesce');
    const op = fc.constantFrom('.', '[', ']', '(', ')', ',', ' + ', ' - ', ' * ', ' / ', ' == ', ' && ', ' || ', ' ? ', ' : ', ' | ', '!', ' = ', '=>', '`', '{', '}');
    const expr = fc.array(fc.oneof(atom, op), { maxLength: 14 }).map((parts) => parts.join(''));
    fc.assert(
      fc.property(fc.oneof(expr, fc.string({ maxLength: 40 })), (source) => {
        const r = attempt(() => evaluatePipeline(source, { scope: scope(), maxSteps: 2000 }));
        if (r.ok) expect(isDangerous(r.value)).toBe(false);
        const t = attempt(() => renderTemplate(`a {{${source}}} b`, { scope: scope(), maxSteps: 2000 }));
        if (t.ok) expect(typeof t.value).toBe('string');
        expect(Object.prototype).not.toHaveProperty('polluted');
        expect(Object.getOwnPropertyNames(Object.prototype)).not.toContain('x');
      }),
      opts
    );
  });

  it('render text without {{ }} unchanged', () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => !s.includes('{{')),
        (text) => {
          expect(renderTemplate(text, { scope: scope() })).toBe(text);
        }
      ),
      opts
    );
  });
});

describe('migrate and validate (TRU-03)', () => {
  const nodeish = fc.record(
    {
      id: fc.oneof(fc.string({ maxLength: 8 }), fc.constantFrom('constructor', '__proto__', 'vars', 'a', 'b')),
      type: fc.oneof(fc.constantFrom('trigger.manual', 'logic.if', 'util.set', 'approval.request', 'logic.loop', 'nope'), fc.string({ maxLength: 10 })),
      settings: fc.oneof(fc.dictionary(fc.string({ maxLength: 6 }), fc.jsonValue({ maxDepth: 2 })), fc.jsonValue({ maxDepth: 1 })),
      x: fc.oneof(fc.integer(), fc.constant(undefined)),
    },
    { requiredKeys: [] }
  );
  const defish = fc.oneof(
    fc.jsonValue({ maxDepth: 3 }),
    fc.record(
      {
        id: fc.string({ maxLength: 8 }),
        schemaVersion: fc.oneof(fc.constant(undefined), fc.constant(0), fc.constant(1), fc.integer({ min: -2, max: 3 })),
        name: fc.string({ maxLength: 10 }),
        nodes: fc.array(nodeish, { maxLength: 6 }),
        edges: fc.array(fc.record({ id: fc.string({ maxLength: 4 }), from: fc.constantFrom('a', 'b', '__proto__'), to: fc.constantFrom('a', 'b', 'c'), port: fc.option(fc.constantFrom('out', 'true', 'approved')) }, { requiredKeys: [] }), { maxLength: 6 }),
      },
      { requiredKeys: [] }
    )
  );

  it('validate never throws and only reports known shapes', () => {
    fc.assert(
      fc.property(defish, (input) => {
        const r = validate(input);
        expect(typeof r.ok).toBe('boolean');
        for (const i of r.issues) expect(['error', 'warning']).toContain(i.level);
        expect(Object.prototype).not.toHaveProperty('polluted');
      }),
      opts
    );
  });

  it('migrate is idempotent, pure, and refuses only newer formats', () => {
    fc.assert(
      fc.property(defish, (input) => {
        const before = canonicalJson(input);
        let once;
        try {
          once = migrate(input);
        } catch (e) {
          expect(e).toBeInstanceOf(FormatVersionError);
          return;
        }
        expect(canonicalJson(input)).toBe(before);
        const twice = migrate(once.definition);
        expect(canonicalJson(twice.definition)).toBe(canonicalJson(once.definition));
        expect(twice.changes).toEqual([]);
      }),
      opts
    );
  });
});

describe('webhook verification (TRU-03)', () => {
  it('accepts the signed request and refuses any change to its body, id, timestamp or signature', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 8, maxLength: 24 }),
        fc.string({ maxLength: 200 }),
        fc.string({ minLength: 1, maxLength: 12 }),
        fc.nat({ max: 3 }),
        fc.string({ minLength: 1, maxLength: 3 }),
        async (secret, body, id, which, change) => {
          const now = 1_800_000_000_000;
          const ts = String(Math.floor(now / 1000));
          const signature = await signWebhook(secret, id, ts, body);
          const h = { id, timestamp: ts, signature };
          expect(await verifyWebhook([secret], h, body, { now })).toBe(true);
          const tampered =
            which === 0
              ? { h, body: body + change }
              : which === 1
                ? { h: { ...h, id: id + change }, body }
                : which === 2
                  ? { h: { ...h, timestamp: String(Number(ts) + 1) }, body }
                  : { h: { ...h, signature: `${signature.slice(0, -4)}${signature.slice(-4) === 'AAAA' ? 'BBBB' : 'AAAA'}` }, body };
          expect(await verifyWebhook([secret], tampered.h, tampered.body, { now })).toBe(false);
          expect(await verifyWebhook([`${secret}x`], h, body, { now })).toBe(false);
        }
      ),
      { numRuns: Math.max(50, Math.floor(RUNS / 3)) }
    );
  });
});
