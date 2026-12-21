# Fuzz and property tests

The interpreter, the template parser, migrations and validation, and webhook verification are fuzzed with [fast-check](https://fast-check.dev). The tests are in `src/fuzz.test.ts`.

| Property | Input |
|---|---|
| Known escapes stay out of reach | A corpus of 33 escape attempts: `constructor.constructor(...)`, `__proto__` reads and writes, `valueOf`, inherited methods, `this`, `globalThis`, `process`, `Function(...)`, `eval`, n8n's `with` bypass, arrow functions, `new`, `import()`, template literals |
| Expressions never throw anything but `ExpressionError`, never return a dangerous value and never pollute a prototype | Random token sequences built from names, operators and brackets, and random strings |
| Text without `{{` renders unchanged | Random strings |
| `validate()` never throws | Random JSON, and random definitions with odd IDs, types, settings, ports and versions |
| `migrate()` is pure, idempotent, and only refuses newer formats | The same |
| A signed webhook verifies, and any change to its body, ID, timestamp or signature, or another secret, doesn't | Random secrets, bodies and IDs |

## When they run

- **Every pull request:** 300 cases per property (`KW_FUZZ_RUNS` unset), well under a second.
- **Nightly:** `npm run fuzz:nightly -w @kraftwizard/workflow-core`, 100,000 cases per property (33,333 for webhooks). `npm run nightly` runs it and the chaos test at 10,000 runs (`src/runtime/chaos.test.ts`, about 30 s), with the seed from `KW_CHAOS_SEED`; CI's scheduled pipeline runs it with the pipeline ID as the seed, so each night tries a different one.

## Results

| Date | Cases per property | Time | Result |
|---|---|---|---|
| 28 October 2026 | 100,000 | 21 s on an Apple M4 | All properties hold |
| 27 October 2026 | 300 | under 1 s | Found a crash: `validate()` and `migrate()` threw on a definition without `nodes` or `edges`. Fixed in `b4ccc77`, with a regression test |

A failing property prints the shrunk counterexample and its seed; rerun it with `fc.assert(…, { seed, path })` to reproduce. Every finding gets a regression test next to the code it fixes and a line in this table.
