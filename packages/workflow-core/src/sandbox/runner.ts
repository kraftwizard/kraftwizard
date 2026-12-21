/**
 * The sandbox's child process: runs one job and exits. It reads the
 * job from stdin, runs the code in a QuickJS interpreter compiled to
 * WebAssembly — its own heap, no host functions, no network, files or timers
 * — and writes the result to stdout. The parent starts it with an empty
 * environment, Node's permission model and a memory cap, and kills it at the
 * wall-clock limit, so even a fault in the interpreter stays in this process.
 */
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import variant from '@jitl/quickjs-wasmfile-release-sync';

interface Job {
  code: string;
  /** The input, as JSON text. */
  input: string;
  memoryBytes: number;
  timeoutMs: number;
  maxOutputBytes: number;
}

type Outcome = { ok: true; value: string } | { ok: false; error: { name: string; message: string } };

async function main(): Promise<void> {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  const job = JSON.parse(raw) as Job;
  const QuickJS = await newQuickJSWASMModuleFromVariant(variant);
  const rt = QuickJS.newRuntime();
  rt.setMemoryLimit(job.memoryBytes);
  rt.setMaxStackSize(256 * 1024);
  // One deadline for everything: the code, its promise jobs and turning its result into JSON.
  const deadline = Date.now() + job.timeoutMs;
  let interrupted = false;
  rt.setInterruptHandler(() => (Date.now() > deadline ? (interrupted = true) : false));
  const vm = rt.newContext();
  // The code and input arrive as strings in the interpreter, never spliced into source.
  for (const [name, value] of [['__code', job.code], ['__input', job.input]] as const) {
    const h = vm.newString(value);
    vm.setProp(vm.global, name, h);
    h.dispose();
  }
  const timeout: Outcome = { ok: false, error: { name: 'TimeoutError', message: `The code ran for more than ${job.timeoutMs} ms` } };
  const failure = (handle: { dispose(): void }): Outcome => {
    const e = vm.dump(handle as never) as { name?: string; message?: string } | string;
    handle.dispose();
    const error = typeof e === 'object' && e ? { name: String(e.name ?? 'Error'), message: String(e.message ?? '').slice(0, 500) } : { name: 'Error', message: String(e).slice(0, 500) };
    return error.message === 'interrupted' ? timeout : { ok: false, error };
  };

  // The code is the body of an async function, so `await` works at its top level. Promise.resolve and
  // JSON.stringify are taken before it runs, so it can't replace them; its result always goes through
  // Promise.resolve, so a promise or any thenable is settled, not encoded as {}.
  let out: Outcome | undefined;
  const r = vm.evalCode(
    '(() => { Object.defineProperty(globalThis, "__kw", { value: Object.freeze({ stringify: JSON.stringify, resolve: Promise.resolve.bind(Promise) }) }); const run = (async () => {}).constructor("input", __code); return __kw.resolve(run(JSON.parse(__input))); })()',
    'code.js'
  );
  if (r.error) out = failure(r.error);
  else {
    const promise = r.value;
    let state = vm.getPromiseState(promise);
    // Run the code's promise jobs until its promise settles, under the same interrupt handler.
    while (state.type === 'pending' && !out) {
      const jobs = rt.executePendingJobs();
      if (jobs.error) out = failure(jobs.error);
      else {
        const ran = jobs.value;
        state = vm.getPromiseState(promise);
        // Nothing left to run and still pending: with no timers, nothing ever will settle it.
        if (state.type === 'pending' && ran === 0) out = { ok: false, error: { name: 'TimeoutError', message: 'The code’s promise never settles: there are no timers to wait on' } };
      }
    }
    if (!out && state.type === 'rejected') out = failure(state.error);
    if (!out && state.type === 'fulfilled') {
      vm.setProp(vm.global, '__result', state.value);
      if (!state.notAPromise) state.value.dispose();
      const s = vm.evalCode('(() => { const v = __result; const s = v === undefined ? "null" : __kw.stringify(v); return typeof s === "string" ? s : "null"; })()', 'result.js');
      if (s.error) out = failure(s.error);
      else {
        const value = vm.getString(s.value);
        s.value.dispose();
        out = Buffer.byteLength(value) > job.maxOutputBytes ? { ok: false, error: { name: 'RangeError', message: `The result is over ${job.maxOutputBytes} bytes` } } : { ok: true, value };
      }
    }
    promise.dispose();
  }
  // An interrupt anywhere — in the code, a promise executor, a job or the encoding — is a timeout, never a result.
  if (interrupted || !out) out = timeout;
  // The process ends with this one job, which frees everything; freeing the interpreter first can
  // abort when interrupted jobs are still queued.
  process.stdout.write(JSON.stringify(out));
}

main().catch((e: unknown) => {
  process.stdout.write(JSON.stringify({ ok: false, error: { name: 'SandboxError', message: e instanceof Error ? e.message.slice(0, 200) : 'The sandbox failed' } }));
  process.exitCode = 1;
});
