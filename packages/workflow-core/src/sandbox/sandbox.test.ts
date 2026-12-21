import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { resolve } from 'node:path';
import { createTestRuntime } from '../testing';
import { createStepRegistry, featuresUsed, validate } from '../index';
import type { WorkflowDefinition } from '../format/types';
import { CODE_STEP, codeStep, createCodeSandbox, nodeHasPermissionModel, type CodeSandbox } from './index';

// From source: the child runs the TypeScript runner with Node's type stripping.
const sandbox = (o: Parameters<typeof createCodeSandbox>[0] = {}): CodeSandbox =>
  createCodeSandbox({ runner: resolve(import.meta.dirname, 'runner.ts'), nodeFlags: ['--experimental-strip-types', '--no-warnings'], ...o });

describe('the code sandbox (TRU-15)', () => {
  const box = sandbox();

  it('runs a function of its input and returns its result as JSON', async () => {
    const r = await box.run('return { total: input.a + input.b, who: String(input.who).toUpperCase(), at: typeof Date.now() };', { a: 2, b: 3, who: 'ada' });
    expect(r).toMatchObject({ ok: true, value: JSON.stringify({ total: 5, who: 'ADA', at: 'number' }) });
    expect((await box.run('const x = 1;', {})).ok && (await box.run('const x = 1;', {}))).toMatchObject({ value: 'null' });
  });

  it('gives the guest no host function: no fetch, require, process, files, timers or host globals', async () => {
    (globalThis as Record<string, unknown>).__hostSecret = 'host-only';
    const names = ['fetch', 'require', 'process', 'module', 'Buffer', 'setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'XMLHttpRequest', 'WebSocket', 'std', 'os', 'Deno', 'Bun', '__hostSecret', 'WebAssembly', 'Atomics'];
    const r = await box.run(`return [${names.map((n) => `typeof ${n}`).join(', ')}];`, {});
    expect(r.ok).toBe(true);
    expect(JSON.parse((r as { value: string }).value)).toEqual(names.map(() => 'undefined'));
    // Not through the Function constructor, the global object or a dynamic import either.
    const deeper = await box.run('return [typeof Function("return this")().process, Object.getOwnPropertyNames(globalThis).sort()];', {});
    const [viaFunction, globals] = JSON.parse((deeper as { value: string }).value) as [string, string[]];
    expect(viaFunction).toBe('undefined');
    // Every global is an ECMAScript built-in (or the job's own code and input): an allowlist, not a denylist.
    const ecmascript = 'AggregateError Array ArrayBuffer BigInt BigInt64Array BigUint64Array Boolean DataView Date Error EvalError FinalizationRegistry Float16Array Float32Array Float64Array Function Infinity Int16Array Int32Array Int8Array InternalError Iterator JSON Map Math NaN Number Object Promise Proxy RangeError ReferenceError Reflect RegExp Set SharedArrayBuffer String Symbol SyntaxError TypeError URIError Uint16Array Uint32Array Uint8Array Uint8ClampedArray WeakMap WeakRef WeakSet __code __input __kw decodeURI decodeURIComponent encodeURI encodeURIComponent escape eval globalThis isFinite isNaN parseFloat parseInt undefined unescape'.split(' ');
    expect(globals.filter((g) => !ecmascript.includes(g))).toEqual([]);
    const imported = await box.run('let out = "none"; import("fs").then(() => { out = "loaded"; }, () => { out = "refused"; }); return out;', {});
    expect(imported).toMatchObject({ ok: true, value: '"none"' });
    const fileRead = await box.run('return typeof import.meta;', {});
    expect(fileRead.ok).toBe(false);
  });

  it('runs the code as an async function body: top-level await works, and a synchronous body still returns its value', async () => {
    expect(await box.run('const a = await Promise.resolve(2); return a;', {})).toMatchObject({ ok: true, value: '2' });
    expect(await box.run('const total = await (async () => input.n * 3)(); return { total };', { n: 4 })).toMatchObject({ ok: true, value: JSON.stringify({ total: 12 }) });
    expect(await box.run('return input.n + 1;', { n: 1 })).toMatchObject({ ok: true, value: '2' });
    expect(await box.run('let s = 0; for (const x of input.xs) s += x; return s;', { xs: [1, 2, 3] })).toMatchObject({ ok: true, value: '6' });
    expect(await box.run('throw new Error("sync throw");', {})).toMatchObject({ ok: false, error: { name: 'Error', message: 'sync throw' } });
  });

  it('settles a returned promise inside the sandbox: its value, or its rejection', async () => {
    expect(await box.run('return Promise.resolve(5);', {})).toMatchObject({ ok: true, value: '5' });
    expect(await box.run('return (async () => 7)();', {})).toMatchObject({ ok: true, value: '7' });
    const awaited = await box.run('return (async () => { const twice = async (n) => n * 2; const a = await twice(input.n); return { a, b: await Promise.all([twice(1), twice(2)]) }; })();', { n: 4 });
    expect(awaited).toMatchObject({ ok: true, value: JSON.stringify({ a: 8, b: [2, 4] }) });
    expect(await box.run('return { then(resolve) { resolve(3); } };', {})).toMatchObject({ ok: true, value: '3' });
    const thrown = await box.run('return (async () => { await null; throw new TypeError("no total"); })();', {});
    expect(thrown).toMatchObject({ ok: false, error: { name: 'TypeError', message: 'no total' } });
    expect(await box.run('return Promise.reject(new RangeError("too big"));', {})).toMatchObject({ ok: false, error: { name: 'RangeError', message: 'too big' } });
  });

  it('never reports a timeout or an unsettled promise as success', async () => {
    const busy = await box.run('return new Promise(() => { while (true) {} });', {}, { timeoutMs: 300 });
    expect(busy).toMatchObject({ ok: false, error: { name: 'TimeoutError' } });
    const spinning = await box.run('const spin = () => Promise.resolve().then(spin); return spin();', {}, { timeoutMs: 300 });
    expect(spinning).toMatchObject({ ok: false, error: { name: 'TimeoutError' } });
    const forever = await box.run('return new Promise(() => {});', {});
    expect(forever).toMatchObject({ ok: false, error: { name: 'TimeoutError', message: expect.stringContaining('no timers') } });
    const caught = await box.run('try { while (true) {} } catch (e) {} return "escaped the deadline";', {}, { timeoutMs: 300 });
    expect(caught).toMatchObject({ ok: false, error: { name: 'TimeoutError' } });
  });

  it('refuses a dynamic import as an error, never as a result', async () => {
    const r = await box.run("return import('node:fs');", {});
    expect(r.ok).toBe(false);
  });

  it('can’t fake its result by replacing Promise.resolve or JSON.stringify', async () => {
    const r = await box.run('const real = Promise.resolve(1).then(() => ({ real: true })); Promise.resolve = () => ({ fake: true }); JSON.stringify = () => "not json{"; globalThis.__kw = null; return real;', {});
    expect(r).toMatchObject({ ok: true, value: JSON.stringify({ real: true }) });
  });

  it('stops an endless loop at the deadline, and the host carries on', async () => {
    const r = await box.run('while (true) {}', {}, { timeoutMs: 300 });
    expect(r).toMatchObject({ ok: false, error: { name: 'TimeoutError' } });
    expect(r.ms).toBeLessThan(3000);
    expect((await box.run('return 1;', {})).ok).toBe(true);
  });

  it('stops a memory bomb at the cap without taking the host down', async () => {
    const small = sandbox({ memoryMb: 16 });
    const before = process.memoryUsage().rss;
    // The cap stops it within milliseconds of starting; the time limit is only a ceiling, for a busy machine that spawns the child slowly.
    const r = await small.run('const a = []; for (;;) a.push(new Array(1e5).fill(a.length));', {}, { timeoutMs: 15_000 });
    expect(r.ok).toBe(false);
    expect((r as { error: { name: string } }).error.name).toMatch(/RangeError|SandboxError|InternalError/);
    // The bomb went off in the child: the host's own memory barely moved.
    expect(process.memoryUsage().rss - before).toBeLessThan(64 * 1024 * 1024);
    expect((await small.run('return "still here";', {})).ok).toBe(true);
  }, 30_000);

  it('contains runaway recursion and huge results', async () => {
    const deep = await box.run('const f = (n) => f(n + 1) + 1; return f(0);', {});
    expect(deep.ok).toBe(false);
    const big = await sandbox({ maxBytes: 1000 }).run('return "x".repeat(5000);', {});
    expect(big).toMatchObject({ ok: false, error: { name: 'RangeError' } });
  });

  it('keeps the guest’s changes to built-ins away from the host', async () => {
    const r = await box.run('Object.prototype.polluted = "yes"; Array.prototype.map = null; JSON.parse = () => 1; return ({}).polluted;', {});
    expect(r).toMatchObject({ ok: true, value: '"yes"' });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect([1].map((x) => x + 1)).toEqual([2]);
  });

  it('resists the known escape routes', async () => {
    const attempts = [
      'return this.constructor.constructor("return typeof process")();',
      'return (async () => {}).constructor("return typeof process")().constructor.name;',
      'return Reflect.ownKeys(globalThis).filter((k) => typeof k === "string" && /process|require|fetch|std|os/.test(k));',
      'Error.prepareStackTrace = (e, s) => s[0].getThis(); try { null.x } catch (e) { return typeof e.stack; }',
      'const p = new Proxy({}, { get: (t, k) => k }); return typeof p.process;',
      'return typeof globalThis.__proto__.__proto__?.constructor?.constructor("return process")();',
      'return [typeof Symbol.for("nodejs.util.inspect.custom"), typeof globalThis[Symbol.for("nodejs.rejection")]];',
      'return typeof (function () { return this; })().require;',
    ];
    for (const code of attempts) {
      const r = await box.run(code, {});
      // Whatever each returns, it never reaches the host: no host object is a function in there.
      expect(JSON.stringify(r), code).not.toMatch(/"function"|process\b.*object|\[object process\]/);
    }
  });

  it('always settles, and the host survives, whatever the code and input (fuzz)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.oneof(fc.string(), fc.constantFrom('return input;', 'throw 1;', 'return input.a.b;', '}{', 'while(1){}', 'return [].constructor.constructor;')), fc.jsonValue(), async (code, input) => {
        const r = await box.run(code, input, { timeoutMs: 200 });
        expect(typeof r.ok).toBe('boolean');
        if (r.ok) JSON.parse(r.value);
      }),
      { numRuns: 25 }
    );
  }, 60_000);

  it('refuses a Node without the permission model rather than run weaker', () => {
    expect(nodeHasPermissionModel('22.12.0')).toBe(false);
    expect(nodeHasPermissionModel('22.13.0')).toBe(true);
    expect(nodeHasPermissionModel('23.4.0')).toBe(false);
    expect(nodeHasPermissionModel('23.5.0')).toBe(true);
    expect(nodeHasPermissionModel('24.0.0')).toBe(true);
  });
});

describe('the Run code step (CAT-15)', () => {
  const def = (code: string, input = '{ "q": "{{start.q}}" }'): WorkflowDefinition => ({
    id: 'wf_code',
    schemaVersion: 1,
    name: 'Code',
    nodes: [
      { id: 'start', type: 'trigger.manual', settings: { inputs: 'q' } },
      { id: 'calc', type: 'code.run', settings: { code, input, timeout: 1 } },
    ],
    edges: [{ id: 'e1', from: 'start', to: 'calc' }],
  });

  async function run(d: WorkflowDefinition, enabledFor?: (t: string) => boolean) {
    const h = createTestRuntime({ registry: createStepRegistry([CODE_STEP]), handlers: { 'code.run': codeStep(sandbox(), { enabledFor }) } });
    const r = await h.runtime.start(d, { q: 'say "hi"' }, { tenantId: 't1' });
    await h.settle();
    return (await h.runtime.get('t1', r.id))!;
  }

  it('is its own feature, unknown to a runtime that doesn’t register it', () => {
    expect(featuresUsed(def('return 1;'))).toEqual(['customCode']);
    expect(validate({ ...def('return 1;'), requires: ['customCode'] }).issues.some((i) => i.code === 'step.unknown')).toBe(true);
    expect(validate({ ...def('return 1;'), requires: ['customCode'] }, { registry: createStepRegistry([CODE_STEP]) }).issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('is off for every tenant until the host turns it on', async () => {
    const off = await run(def('return 1;'));
    expect(off.steps.calc.attempts.at(-1)?.error?.code).toBe('code.disabled');
    const other = await run(def('return 1;'), (t) => t === 'someone-else');
    expect(other.status).toBe('failed');
  });

  it('runs for a tenant that has it on: the input’s values JSON-encoded, the code never rendered', async () => {
    const r = await run(def('return { got: input.q, literal: "{{start.q}}" };'), (t) => t === 't1');
    expect(r.status).toBe('succeeded');
    expect(r.steps.calc.output).toEqual({ result: { got: 'say "hi"', literal: '{{start.q}}' } });
  });

  it('fails the step on an error or the time limit, without retrying', async () => {
    const err = await run(def('throw new Error("bad total");'), () => true);
    expect(err.steps.calc.attempts).toHaveLength(1);
    expect(err.steps.calc.attempts[0].error).toMatchObject({ code: 'code.error', message: expect.stringContaining('bad total') });
    const slow = await run(def('while (true) {}'), () => true);
    expect(slow.steps.calc.attempts[0].error?.code).toBe('code.timeout');
  });
});
