#!/usr/bin/env node
/**
 * Bundle-size budgets for every published entry point.
 *
 * Each entry is bundled the way a consumer's bundler would — its own
 * dependencies and peers left external, minified — and its gzipped size
 * compared with the budget below. Nothing measured this: a tree-shaking
 * failure added 114 kB to an import of one helper, and source maps made up
 * 58 % of a tarball, before anyone looked. A budget is set a little above the
 * size at the time; raise it deliberately, with the reason in the commit.
 *
 *   node scripts/size-check.mjs           check
 *   node scripts/size-check.mjs --report  print sizes without failing
 */
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtinModules } from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const KB = 1024;

/** Gzipped bytes allowed per entry point, as `package/entry`. */
const BUDGETS = {
  // 32.6 kB, then 34.2 kB with wave 1 of the GA review: the ReDoS guard that
  // refuses overlapping and alternating repeats (+1.0 kB, F-03), the built-in
  // type table the components take their implied rules from, so browser and
  // server rules have one source (+0.4 kB, F-01), and hidden fields reading as
  // empty, 'today' in a time zone and the async-race fixes (F-04 to F-06).
  // 35.0 kB with wave 2's security fixes: the log action showing no
  // sensitive value (F-17) and fields derived from a sensitive field counted
  // as sensitive (+0.6 kB, F-19). Loading the guard lazily would make pattern
  // checks and `matches` conditions async, a design change, so not that.
  // Every browser page loads this, and 35.5 kB is wave 2's ceiling. Split at
  // 35.3 kB: Spanish and French (3.1 kB) moved to ./locales, fetched on first
  // use, for 32.6 kB with the fetch, 2.9 kB under the ceiling.
  'core/.': 35.5 * KB,
  // 7.2 kB with the form's logic for re-checking a submission on a server:
  // conditions (with their date comparisons), computed values and the
  // bounded pattern test, which the SaaS validates submissions with; 7.8 kB
  // with the sensitive-field rule it strips unfinished responses with; 8.7 kB
  // with the stronger ReDoS guard and setPatternEngine (F-03); 9.75 kB
  // (9,983 bytes) with tableTotal and tableHeaderRows, for a server that
  // writes a table's answers out. Nothing in a browser imports this entry.
  'core/./server': 9.8 * KB,
  // `validateValues`: the form store the renderer runs, without zustand, and
  // its default messages, 16.0 kB. An entry of its own so that `./server`
  // stays small for servers that only check schemas. 21.4 kB failing closed
  // (F-01, F-03 to F-06): validateSchema run first, the built-in type table,
  // the kind and option checks, the ReDoS guard and setPatternEngine, hidden
  // fields read as empty, and 'today' in the respondent's zone. 21.3 kB with
  // the store's wave 2 and 3 fixes, then 21.8 kB (22,355 bytes) with
  // fromFormData beside validateValues, +0.5 kB, the two used together on a
  // server (F-14). Server-only: no browser bundle carries it.
  'core/./server/validate': 22 * KB,
  // Core's Spanish and French, out of the main entry (35.3 kB with them, 32.6
  // kB without): fetched the first time a form asks for one, imported by an
  // app that wants them at first paint, by ./server/validate and by the
  // designer. 4.0 kB (4,084 bytes), the strings and their registration.
  'core/./locales': 4.5 * KB,
  'components/.': 58 * KB,
  'components/./google-map': 11 * KB,
  // The built-in types as data, for a server: no components and no React.
  'components/./catalogue': 7.5 * KB,
  'builder/.': 56 * KB,
  // 6.2 kB for the filled report (tables, matrices, repeaters, signatures,
  // document details), approved by the founder on 2026-11-10; then 6.5 kB
  // (6,656 bytes) for ☐ ☒ ✓ drawn as shapes, whatever the font, approved by
  // the founder on 2026-11-10.
  'builder/./pdf-export': 6656,
  'builder/./server': 4 * KB,
  // The Spanish draft of the designer's strings (F-10), loaded apart from
  // the designer the first time it runs in Spanish: 6.8 kB, its 506 strings
  // and the built-in types' names; 8,380 bytes with the worksheet editors
  // (tables about 485, calculation 200, document details 55 of it), whose
  // English loads with those panels and whose Spanish is here, as a host
  // passes this pack whole.
  'builder/./locales/es': 8.2 * KB,
  // 4.4 kB after workflow pipes and templates; 6.0 kB with the shared
  // function catalogue (MAP-04: time-zone date maths, get, default, first,
  // json, domain) and pipes as functions (MAP-03). Forms code that imports
  // evaluateExpression alone pays ~4.4 kB of it (probe below).
  // 6.6 kB (6,770 bytes) with the seven worksheet functions, which a form
  // evaluates synchronously, so they can't load apart.
  'expressions/.': 6.7 * KB,
  // A schema's expressions checked: the parser and catalogue again, for the
  // designer and a server's checks, which forms don't load.
  'expressions/./checks': 5.5 * KB,
  'sanitize-dompurify/.': 1 * KB,
  'themes/.': 1 * KB,
  // The format, 30 manifests, cron and the runtime engine (44 kB). Milestone 2
  // (flow control) added 10 kB, nearly all engine: parallel branches,
  // sub-workflows, Repeat, approval rules, business calendars, respond to the
  // caller and flow control. Servers import it whole; the editor no longer
  // does — it imports the format from here and loads ./runtime on its first
  // dry run (probe below). ./steps repeats the format code it needs.
  // Milestone 3 (editor and versions) added 1.9 kB: run migration, re-run,
  // in-flight checks, breakpoints, saved test cases, the diff and the
  // notes-and-groups checks; Git sync went to ./git instead.
  // Production readiness (G-01 to G-09) added about 1.8 kB, all on the server
  // path: the outbox, the sweeper, poison jobs, lease handling and the
  // parallel-join check. The editor loads none of the engine (probe below).
  // Waves 2 and 3 added 4.4 kB, again all server-side: approval delivery,
  // the state, template and definition limits, liveness, readiness and
  // gauges, batched schedule claims, pruning and retention, cancel and
  // pause during a step, credential audits and cross-process refresh.
  // Wave 4 added 2.8 kB: subjects and erasure, the queue's rank, the form a
  // manual start checks its input against, registered events, Switch cases,
  // the HTTP step's error check, connection schemes and the pause switch.
  // The editor's share stays within the up-front probe below.
  'workflow-core/.': 60 * KB,
  // The engine and in-memory adapters alone (40 kB, the format code it needs
  // included), for the editor to load lazily.
  // 51.9 kB with wave 4's engine growth (erasure, the pause switch, start forms, limit events);
  // 54.4 kB with wave 5 and 6's (the start source, hostRef, held runs, runtime.webhooks with
  // the webhook handler it builds on). Loaded only for test runs, never up front.
  'workflow-core/./runtime': 55.5 * KB,
  // Definitions in Git (VER-15), server-side, with the format code it checks them with.
  'workflow-core/./git': 20 * KB,
  // Operations on the host (milestone 4): alerts, log streaming, insights,
  // comparing runs, secret managers and the audit log.
  // 7.0 kB once the log sinks and Vault go through the pinned outbound fetch
  // (G-04); the editor's ops screens import only compareRuns and auditToCsv,
  // which a bundler keeps apart.
  'workflow-core/./ops': 7.5 * KB,
  // MCP (milestone 6): workflows as tools, and the Call MCP tool step's handler.
  // 5.5 kB with the pinned fetch and capped answers (G-04, G-05).
  'workflow-core/./mcp': 6 * KB,
  // More than one connector partner (milestone 6): routing, a partner over HTTP, conformance.
  // 4.0 kB once answers are read within the response limit (G-05).
  'workflow-core/./partners': 4.5 * KB,
  // The Run code sandbox (milestone 7): spawns its child; QuickJS is an optional peer, not counted.
  'workflow-core/./sandbox': 3 * KB,
  // 15.4 kB with the pinned fetch, the wider guard and capped answers (G-04, G-05);
  // 7.7 kB once polling triggers stopped bundling the manifests to migrate with (wave 4).
  'workflow-core/./steps': 8.5 * KB,
  // Fetch, Express and Fastify adapters for the webhook handler (CAT-02).
  'workflow-core/./webhooks': 1 * KB,
  // 7.2 kB with schema version 3: parallel waits, flow counters, priority;
  // 8.6 kB with version 4: the outbox, the sweeper's queries, database-clock
  // leases and the lock-free migrate (G-02, G-03, G-09); 10.0 kB with
  // version 5: timers, schedule claims, event matches, pruning (G-12 to G-29);
  // 10.7 kB with version 6 and optional row-level security (wave 4); 11.2 kB with
  // the system role for scans across tenants and a host's write with each run.
  'workflow-core/./postgres': 12 * KB,
  // The runtime again, plus the fake clock and the conformance suites; the
  // durability suite (G-01 to G-03) and the engine's growth added 3.7 kB;
  // 59.8 kB with wave 4's engine growth and conformance cases; 62.7 kB with waves 5 and 6's.
  'workflow-core/./testing': 64 * KB,
  // The editor, inspector, run list and run inspector (88 kB, with milestone
  // 2's working-hours and flow-control settings, parallel connections and
  // approvals, and their messages), without React Flow, the forms renderer
  // or workflow-core (dependencies). About 18 kB of it is the English and
  // Spanish messages.
  'workflow-builder/.': 90 * KB,
  // Ops screens (milestone 4): compare runs, insights, alert rules, audit log
  // and roles. Its own entry, so the editor never loads them.
  'workflow-builder/./ops': 14 * KB,
  // Custom elements for Vue, Angular and plain JavaScript (milestone 5): the
  // editor, run list and run inspector with a 2 kB wrapper. A React host
  // never loads it. 90 kB with milestone 5's keyboard and screen-reader fixes.
  'workflow-builder/./element': 92 * KB,
  // The fake model and the failure account (milestone 6), for hosts and tests.
  'workflow-builder/./ai': 2 * KB,
  // Language packs (milestone 5): every string of the editor, run screens and
  // ops screens. A host loads only its own; English and Spanish come with the
  // editor.
  // Milestone 6 added the copilot, failure explanations and the MCP step (48 strings each).
  'workflow-builder/./locales/fr': 18 * KB,
  'workflow-builder/./locales/de': 18 * KB,
  'workflow-builder/./locales/pt-BR': 18 * KB,
  // Arabic has six plural forms; Arabic and Hebrew script take more bytes.
  'workflow-builder/./locales/ar': 25 * KB,
  'workflow-builder/./locales/he': 22 * KB,
};

/**
 * A consumer importing one small helper should not pay for the package.
 * The optional fourth element bundles those dependencies after all, and keeps
 * these external — for what an app loads up front.
 */
const PROBES = {
  // The editor with the workflow-core code it loads up front: 107 kB. The
  // engine (./runtime) loads on the first dry run; before the split, the
  // editor loaded it up front, at 129 kB. A hard ceiling: panels, dialogs,
  // the co-editing session and their strings load when first used.
  'workflow-builder + core, up front': ["export * from '@kraftwizard/workflow-builder';", 108 * KB, 'workflow-builder', { bundle: ['@kraftwizard/workflow-core', '@kraftwizard/workflow-builder'], external: ['@kraftwizard/workflow-core/runtime'] }],
  'components: cn alone': ["import { cn } from '@kraftwizard/forms-components'; console.log(cn('a'));", 3 * KB, 'components'],
  // Forms share the function catalogue, the time-zone date maths included
  // (MAP-04), and pay 0.5 kB for pipes they can opt into (MAP-03); never
  // for templates, their checks or path analysis. 4.4 kB, then 4.7 kB with
  // conversions to text that count length and stop at the limit before
  // building it: a list turned into text by +, a comparison or json() (F-15).
  // 4.8 kB (4,925 bytes) with a parse cache, so a form recomputing on every
  // keystroke doesn't parse each expression again; 5.0 kB (5,127 bytes) with
  // the seven worksheet functions, sumOf, log, log10, exp, median, stdev, fixed.
  'expressions: evaluateExpression alone': ["import { evaluateExpression } from '@kraftwizard/expressions'; console.log(evaluateExpression('1'));", 5.1 * KB, 'expressions'],
};

const report = process.argv.includes('--report');
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;
let failed = 0;

/**
 * What loads up front: the entry and the chunks it imports statically, each
 * gzipped. Code behind a dynamic `import()` — a panel opened later — loads
 * when it's needed and isn't counted.
 */
async function measure(contents, resolveDir, external) {
  const result = await build({
    stdin: { contents, resolveDir, loader: 'js' },
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    splitting: true,
    outdir: join(root, '.size-check'),
    metafile: true,
    // Node's own modules (the server entries') are never part of a bundle.
    external: [...(external ?? []), ...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
    logLevel: 'silent',
  });
  const outputs = result.metafile.outputs;
  const files = new Map(result.outputFiles.map((f) => [f.path.slice(root.length + 1), f.contents]));
  const entry = Object.keys(outputs).find((k) => outputs[k].entryPoint === '<stdin>');
  const seen = new Set();
  const visit = (k) => {
    if (seen.has(k)) return;
    seen.add(k);
    for (const i of outputs[k].imports) if (i.kind === 'import-statement' && outputs[i.path]) visit(i.path);
  };
  visit(entry);
  return [...seen].reduce((n, k) => n + gzipSync(files.get(k)).length, 0);
}

for (const [key, budget] of Object.entries(BUDGETS)) {
  const [dir, entry] = [key.slice(0, key.indexOf('/')), key.slice(key.indexOf('/') + 1)];
  const pkgDir = join(root, 'packages', dir);
  const manifest = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const target = manifest.exports[entry]?.import?.default;
  if (!target) throw new Error(`${manifest.name}: no import entry for "${entry}"`);
  const external = [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {}), '*.css'];
  const size = await measure(`export * from ${JSON.stringify(join(pkgDir, target))};`, pkgDir, external);
  const over = budget > 0 && size > budget;
  if (over) failed += 1;
  console.log(`${over ? '✗' : '✓'} ${`${manifest.name}${entry === '.' ? '' : entry.slice(1)}`.padEnd(36)} ${kb(size).padStart(9)}  budget ${kb(budget)}`);
}

for (const [name, [code, budget, dir, o = {}]] of Object.entries(PROBES)) {
  const manifest = JSON.parse(readFileSync(join(root, 'packages', dir, 'package.json'), 'utf8'));
  const deps = [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})].filter((d) => !(o.bundle ?? []).includes(d));
  const external = [...deps, ...(o.external ?? []), '*.css'];
  const size = await measure(code, join(root, 'packages', dir), external);
  const over = budget > 0 && size > budget;
  if (over) failed += 1;
  console.log(`${over ? '✗' : '✓'} ${name.padEnd(36)} ${kb(size).padStart(9)}  budget ${kb(budget)}`);
}

if (failed && !report) {
  console.error(`\n${failed} entry point(s) over budget.`);
  process.exit(1);
}
