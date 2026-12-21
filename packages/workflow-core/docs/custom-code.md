# Custom code: the Run code step

**Run code** (`code.run`) lets a workflow's author write a short
JavaScript function for what the other steps can't do: a pricing rule, a
reshaping of data, a calculation. It runs behind a real isolation boundary
, never in your process, and it is **off for every tenant** until you
turn it on.

## What you need

- **Node 22.13 or later** (or 23.5 or later). The sandbox runs each job in a
  child process under Node's stable permission model (`--permission`,
  `--allow-fs-read`), which arrived in those versions. On an older Node,
  `createCodeSandbox()` throws instead of running without it.
- The two optional peers, at these exact versions:

  ```sh
  npm install quickjs-emscripten-core@0.32.0 @jitl/quickjs-wasmfile-release-sync@0.32.0
  ```

  Hosts that don't use custom code never install them: nothing else in the
  package loads them. Both are MIT ([notices](../THIRD_PARTY_NOTICES.md)).

## Setting it up

Register the step's manifest wherever steps are listed (the runtime, and the
editor's `registry` so authors see it), and give the runtime the handler with
the tenants that have it on:

```ts
import { createRuntime, createStepRegistry, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';
import { CODE_STEP, codeStep, createCodeSandbox } from '@kraftwizard/workflow-core/sandbox';

declare function workspaceHasCustomCode(tenantId: string): Promise<boolean>;

const sandbox = createCodeSandbox({ memoryMb: 32, maxTimeoutMs: 10_000, concurrency: 4 });

export const codeRuntime = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  registry: createStepRegistry([CODE_STEP]),
  handlers: { 'code.run': codeStep(sandbox, { enabledFor: (tenantId) => workspaceHasCustomCode(tenantId) }) },
});
```

In the editor, pass `createStepRegistry([CODE_STEP])` as `registry`, and
leave `code.run` out of `allowedSteps` for workspaces that don't have it.

A definition that uses the step requires the `customCode` feature. A runtime
without the step registered refuses it (`step.unknown`) instead of running it
wrongly.

## The step

- **Input:** a JSON object. Its `{{ }}` values are JSON-encoded, as an HTTP
  body's are, so a value can't add fields.
- **Code:** the body of `async function (input) { … }`; return the result,
  and use `await` anywhere in it, top level included. The
  code is the author's text exactly — `{{ }}` in it is not filled in.
- **Time limit:** 1 to 30 seconds (2 by default), and never more than the
  sandbox's `maxTimeoutMs`.
- **Output:** `{{<id>.result}}`, what the code returned, as JSON.

The code gets the ECMAScript built-ins and nothing else: no network, files,
timers, `require`, `import`, `process`, environment or host objects.

**Async code works:** the code may return a promise, use `async` functions
and `await`; the sandbox settles the promise before the time limit and uses
its value, and a rejection fails the step with the error's name and message.
There are **no timers**, though, so nothing can wait on time: a promise that
only time could settle (or one that never settles) fails with
`code.timeout`.

A thrown error, the time limit or the memory limit fails the step
(`code.error`, `code.timeout`, `code.limit`) and isn't retried, since the same
code and input would fail again. An interrupt at the time limit — even inside
a promise or a `try` — always ends as a timeout, never as a result. A tenant without custom code turned on
gets `code.disabled`.

Dry runs in the editor return sample output for the step, as for every
external step; the code runs only on your servers.

## How it is isolated

Each run starts a new Node process that runs the code in QuickJS compiled to
WebAssembly:

1. **The interpreter is the boundary.** The code runs in its own WebAssembly
   memory with no host function given to it; code and input go in as strings
   and the result comes out as JSON text. Memory, stack and time limits
   bound it.
2. **The process is defence in depth.** An empty environment, Node's
   permission model (no file writes, child processes, workers or add-ons;
   reads only of the sandbox's own files), no code generation from strings,
   a heap cap, and a kill at the wall clock. A crash or a memory bomb ends
   that process, never yours.

Node's permission model is not a sandbox against code that has escaped the
interpreter, and it doesn't block the network; the guest can't reach the
network because the interpreter has none. If you run code from tenants you
don't trust, run your workers in a container or VM of their own as well. The
[threat model](threat-model.md#11-author-written-code-escaping-the-sandbox)
has the details and what the tests prove.
