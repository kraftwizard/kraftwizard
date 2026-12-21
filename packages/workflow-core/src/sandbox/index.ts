/**
 * @kraftwizard/workflow-core/sandbox — the Run code step behind a
 * real isolation boundary. Server only.
 *
 * Each run gets a new child process that runs the code in QuickJS compiled to
 * WebAssembly. Two boundaries stand between the code and your host:
 *
 * 1. **The interpreter.** The code runs in its own WebAssembly heap, with no
 *    host function given to it: no network, files, timers, `require`,
 *    `process` or environment. A memory limit, a stack limit and an interrupt
 *    at the deadline bound what it can use.
 * 2. **The process.** A separate Node process with an empty environment,
 *    Node's permission model (no file writes, child processes, workers or
 *    native add-ons; reads only of the sandbox's own files), a heap cap, and
 *    a kill at the wall-clock limit. A crash or a fault in the interpreter
 *    ends that process, not yours.
 *
 * Input and output cross as JSON text only. Nothing here is an in-process
 * sandbox such as `vm` or vm2. Needs the optional peers
 * `quickjs-emscripten-core` and `@jitl/quickjs-wasmfile-release-sync`.
 *
 * @module
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FatalError } from '../runtime/errors';
import type { StepHandler } from '../runtime/types';
import { jsonBody } from '../steps-external/http';

export { CODE_STEP } from '../steps/code';

/** Limits for every run; a step's own time limit can only be lower. */
export interface SandboxOptions {
  /** The interpreter's memory, in MB. Default 32, at most 512. */
  memoryMb?: number;
  /** The longest any run may take, in ms. Default 30 000. */
  maxTimeoutMs?: number;
  /** The largest input and result, as JSON, in bytes. Default 1 MB. */
  maxBytes?: number;
  /** Runs at once; the rest wait their turn. Default 4. */
  concurrency?: number;
  /** @internal The child program, for tests that run from source. */
  runner?: string;
  /** @internal Extra Node flags for the child, for tests that run from source. */
  nodeFlags?: string[];
}

/** What the code did: returned a result, as JSON text, or failed. */
export type SandboxOutcome = { ok: true; value: string } | { ok: false; error: { name: string; message: string } };
/** One run's outcome and how long it took, in ms. */
export type SandboxResult = SandboxOutcome & { ms: number };

const here = typeof __dirname === 'string' ? __dirname : dirname(fileURLToPath(import.meta.url));

/**
 * Whether this Node has the stable permission model the child runs under:
 * `--permission` and `--allow-fs-read` arrived in 22.13.0 and 23.5.0.
 */
export function nodeHasPermissionModel(version = process.versions.node): boolean {
  const [major, minor] = version.split('.').map(Number);
  return major >= 24 || (major === 23 && minor >= 5) || (major === 22 && minor >= 13);
}

/** The `node_modules` folder a package is installed in, from its entry. */
function modulesDir(require: NodeRequire, name: string): string | null {
  try {
    let dir = dirname(require.resolve(name));
    while (!dir.endsWith('node_modules') && dirname(dir) !== dir) dir = dirname(dir);
    return dir.endsWith('node_modules') ? dir : null;
  } catch {
    return null;
  }
}

/**
 * A sandbox for author-written code. `run(code, input)` runs `code` as the
 * body of `async function (input) { … }` — so `await` works at its top level —
 * and resolves with what it returned.
 */
export function createCodeSandbox(o: SandboxOptions = {}) {
  // Without the permission model the child would run without its second boundary: refuse rather than run weaker.
  if (!nodeHasPermissionModel()) throw new Error(`The sandbox needs Node 22.13 or later (or 23.5 or later) for --permission; this is Node ${process.versions.node}`);
  const memoryMb = Math.min(Math.max(8, o.memoryMb ?? 32), 512);
  const maxTimeoutMs = Math.min(Math.max(100, o.maxTimeoutMs ?? 30_000), 120_000);
  const maxBytes = o.maxBytes ?? 1024 * 1024;
  const runner = o.runner ?? join(here, 'sandbox-runner.js');
  const require = createRequire(join(here, 'index.js'));
  const modules = ['quickjs-emscripten-core', '@jitl/quickjs-wasmfile-release-sync'].map((n) => modulesDir(require, n));
  if (modules.includes(null)) throw new Error('The sandbox needs quickjs-emscripten-core and @jitl/quickjs-wasmfile-release-sync installed');
  // The child may read its own program and the interpreter's packages, and nothing else.
  const readable = [...new Set([runner, ...(modules as string[])])];

  let active = 0;
  const waiting: Array<() => void> = [];
  const slot = async () => {
    if (active >= (o.concurrency ?? 4)) await new Promise<void>((r) => waiting.push(r));
    active++;
  };
  const release = () => {
    active--;
    waiting.shift()?.();
  };

  async function run(code: string, input: unknown, limits: { timeoutMs?: number } = {}): Promise<SandboxResult> {
    const timeoutMs = Math.min(Math.max(50, limits.timeoutMs ?? 2000), maxTimeoutMs);
    const json = JSON.stringify(input ?? null);
    if (Buffer.byteLength(json) > maxBytes) return { ok: false, error: { name: 'RangeError', message: `The input is over ${maxBytes} bytes` }, ms: 0 };
    if (Buffer.byteLength(code) > 256 * 1024) return { ok: false, error: { name: 'RangeError', message: 'The code is over 256 KB' }, ms: 0 };
    await slot();
    const started = Date.now();
    try {
      return await new Promise<SandboxResult>((resolve) => {
        const child = spawn(
          process.execPath,
          [
            '--permission',
            ...readable.map((p) => `--allow-fs-read=${p}`),
            `--max-old-space-size=${memoryMb * 2 + 64}`,
            '--disallow-code-generation-from-strings',
            ...(o.nodeFlags ?? []),
            runner,
          ],
          { env: {}, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
        );
        let out = '';
        let size = 0;
        let settled = false;
        const done = (r: SandboxOutcome) => {
          if (settled) return;
          settled = true;
          clearTimeout(kill);
          resolve({ ...r, ms: Date.now() - started } as SandboxResult);
        };
        // The wall clock: the interpreter stops itself at the deadline; this ends the process if it can't.
        const kill = setTimeout(() => {
          child.kill('SIGKILL');
          done({ ok: false, error: { name: 'TimeoutError', message: `The code ran for more than ${timeoutMs} ms` } });
        }, timeoutMs + 3000);
        child.stdout.on('data', (d: Buffer) => {
          size += d.length;
          if (size > maxBytes + 4096) {
            child.kill('SIGKILL');
            done({ ok: false, error: { name: 'RangeError', message: `The result is over ${maxBytes} bytes` } });
          } else out += d.toString('utf8');
        });
        child.stderr.resume();
        child.on('error', () => done({ ok: false, error: { name: 'SandboxError', message: 'The sandbox couldn’t start' } }));
        child.on('close', () => {
          try {
            const r = JSON.parse(out) as SandboxOutcome;
            if (!r.ok && r.error.message === 'interrupted') done({ ok: false, error: { name: 'TimeoutError', message: `The code ran for more than ${timeoutMs} ms` } });
            else if (!r.ok && /out of memory/i.test(r.error.message)) done({ ok: false, error: { name: 'RangeError', message: `The code used more than ${memoryMb} MB` } });
            else done(r);
          } catch {
            done({ ok: false, error: { name: 'SandboxError', message: 'The code stopped the sandbox (too deep, or too much memory)' } });
          }
        });
        child.stdin.on('error', () => undefined);
        child.stdin.end(JSON.stringify({ code, input: json, memoryBytes: memoryMb * 1024 * 1024, timeoutMs, maxOutputBytes: maxBytes }));
      });
    } finally {
      release();
    }
  }

  return { run };
}

/** A {@link createCodeSandbox} sandbox, as `createCodeSandbox` returns it. */
export type CodeSandbox = ReturnType<typeof createCodeSandbox>;

/** Which tenants may run custom code. */
export interface CodeStepOptions {
  /** Whether a tenant has custom code turned on. Without it, no tenant has. */
  enabledFor?: (tenantId: string) => boolean | Promise<boolean>;
}

/**
 * The handler for `code.run`. Off for every tenant until
 * `enabledFor` says otherwise. The code is the step's own text, never
 * rendered: `{{ }}` in it stays as written. The input's `{{ }}` values are
 * JSON-encoded, as an HTTP body's are. A failure in the code fails the step;
 * running it again gives the same answer, so it isn't retried.
 */
export function codeStep(sandbox: CodeSandbox, o: CodeStepOptions = {}): StepHandler {
  return async (ctx) => {
    // Off for every tenant unless the host turns it on.
    if (!(await o.enabledFor?.(ctx.tenantId))) throw new FatalError('Custom code isn’t turned on for this workspace', { code: 'code.disabled' });
    const code = String(ctx.raw.code ?? '');
    if (!code.trim()) throw new FatalError('There’s no code to run', { code: 'code.empty' });
    const raw = jsonBody(ctx, String(ctx.raw.input ?? ''));
    let input: unknown = {};
    try {
      input = raw ? JSON.parse(raw) : {};
    } catch {
      throw new FatalError('The input isn’t a JSON object', { code: 'code.input' });
    }
    const seconds = Number(ctx.settings.timeout) || 2;
    const r = await sandbox.run(code, input, { timeoutMs: Math.min(Math.max(1, seconds), 30) * 1000 });
    if (!r.ok) throw new FatalError(`The code failed: ${r.error.name}: ${r.error.message}`, { code: r.error.name === 'TimeoutError' ? 'code.timeout' : r.error.name === 'RangeError' ? 'code.limit' : 'code.error' });
    let result: unknown;
    try {
      result = JSON.parse(r.value);
    } catch {
      throw new FatalError('The code’s result isn’t JSON', { code: 'code.result' });
    }
    return { output: { result } };
  };
}
