#!/usr/bin/env node
/**
 * The consumer smoke test: every published package as an app outside this
 * repository gets it. Monorepo tests resolve the packages from their sources,
 * with hoisted dependencies and path aliases, so they can't see a broken link
 * in a shipped doc, a dependency only hoisting supplied, or types that don't
 * resolve under an app's settings. This packs every package and installs only
 * the tarballs into throwaway projects in the system temp folder.
 *
 *   node scripts/consumer-smoke.mjs                 everything
 *   node scripts/consumer-smoke.mjs --only=types    some parts: static, types, server, embed, examples
 *   node scripts/consumer-smoke.mjs --keep          leave the projects behind to look at
 *   node scripts/consumer-smoke.mjs --logs=<dir>    write each step's log there (CI keeps them)
 *
 * Checks:
 *   - static: no relative import in a tarball leaves its package, and no bare
 *     import is undeclared; no stylesheet has a selector outside the package's
 *     own classes; no sdk devDependency is installed through the packages.
 *   - types: every typed entry resolves under `bundler`, `node16` and
 *     `nodenext`, ESM and CJS; and once more with `skipLibCheck: false`.
 *   - server: a plain Node script, ESM and CommonJS with no bundler, checks a
 *     submission in Spanish and in French, several at once: the entry fetches
 *     those languages from the installed package, and with their file gone it
 *     answers in English and the submission still goes through.
 *   - embed: a Vite + React 19 app and a Next.js 15 app with the forms
 *     renderer, the forms builder and the workflow editor build, render with
 *     no console errors, show both licence watermarks on a real origin and
 *     none on localhost, and give each part the same computed styles alone as
 *     on one page with all of them.
 *   - examples: the four workflow examples, rewired from the sources to the
 *     tarballs, type-check, build and run; Orbit and the Next.js example each
 *     take a signed webhook.
 *
 * Needs every package built (`npm run build`), Chromium for Playwright
 * (`npx playwright install chromium`), the npm registry, and for Orbit a
 * Postgres: `DATABASE_URL`, or a local PostgreSQL its dev script can start.
 */
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, createWriteStream } from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SDK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const ONLY = new Set((args.find((a) => a.startsWith('--only='))?.slice(7) ?? 'static,types,server,embed,examples').split(','));
const KEEP = args.includes('--keep');
const WORK = mkdtempSync(join(tmpdir(), 'kw-consumer-'));
const LOGS = resolve(args.find((a) => a.startsWith('--logs='))?.slice(7) ?? join(WORK, 'logs'));
mkdirSync(LOGS, { recursive: true });

/**
 * Checks known to fail, each with what it waits on. One that starts passing
 * fails the run, so the entry is removed rather than left to hide a regression.
 */
const EXPECTED_FAILURES = {
  // By check name, for example:
  // 'types: skipLibCheck false': {
  //   why: "a dependency's typings don't compile with skipLibCheck: false",
  //   issue: '<the issue that tracks it>',
  //   only: (line) => line.includes('node_modules/<dependency>/'), // the only errors expected
  // },
};

/* --------------------------------- helpers --------------------------------- */

const results = [];
const record = (name, ok, detail = '') => {
  const xf = EXPECTED_FAILURES[name];
  const entry = xf ? (ok ? { name, ok: false, detail: `passed, but is listed as expected to fail: remove it from EXPECTED_FAILURES (${xf.issue})` } : { name, ok: true, xfail: true, detail: `expected to fail: ${xf.why}. ${xf.issue}` }) : { name, ok, detail };
  results.push(entry);
  console.log(`${entry.xfail ? '~' : entry.ok ? '✓' : '✗'} ${name}${entry.detail ? ` — ${entry.detail}` : ''}`);
};
const children = new Set();

/** Runs a command; resolves with its exit code and output, which also goes to logs/<log>.log. */
function run(cmd, argv, { cwd = WORK, env = {}, log } = {}) {
  return new Promise((done) => {
    const child = spawn(cmd, argv, { cwd, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const file = log ? createWriteStream(join(LOGS, `${log}.log`)) : null;
    const take = (b) => ((out += b), file?.write(b));
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('close', (code) => (file?.end(), done({ code, out })));
  });
}

/** Starts a long-running process in its own group; it's stopped at the end. */
function serve(cmd, argv, { cwd, env = {}, log }) {
  const child = spawn(cmd, argv, { cwd, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  const file = createWriteStream(join(LOGS, `${log}.log`));
  child.stdout.pipe(file);
  child.stderr.pipe(file);
  children.add(child);
  return child;
}

/** Stops a server: SIGTERM to the process, which cleans up after itself, then its group. */
async function stop(child) {
  if (child.exitCode !== null) return children.delete(child);
  child.kill('SIGTERM');
  const exited = await Promise.race([new Promise((r) => child.once('exit', () => r(true))), wait(15_000).then(() => false)]);
  try {
    process.kill(-child.pid, exited ? 'SIGTERM' : 'SIGKILL');
  } catch {
    // The group has gone already.
  }
  children.delete(child);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
async function up(url, ms = 120_000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(500)) {
    try {
      if ((await fetch(url)).status < 500) return true;
    } catch {
      // Not listening yet.
    }
  }
  return false;
}
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const write = (dir, files) => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
};

/* ---------------------------------- pack ----------------------------------- */

const PACKAGES = readdirSync(join(SDK, 'packages'))
  .map((d) => join(SDK, 'packages', d))
  .filter((d) => existsSync(join(d, 'package.json')) && !json(join(d, 'package.json')).private);
const TARBALLS = join(WORK, 'tarballs');
mkdirSync(TARBALLS);
const tarball = {};

async function pack() {
  for (const dir of PACKAGES) {
    const { name } = json(join(dir, 'package.json'));
    if (!existsSync(join(dir, 'dist'))) throw new Error(`${name} isn't built: run npm run build first`);
    const { code, out } = await run('npm', ['pack', '--json', '--pack-destination', TARBALLS], { cwd: dir, log: `pack-${name.split('/')[1]}` });
    if (code) throw new Error(`npm pack of ${name} failed`);
    tarball[name] = join(TARBALLS, JSON.parse(out.slice(out.indexOf('[')))[0].filename);
  }
}

/** A package.json that installs every tarball, and resolves the packages' dependencies on each other to them too. */
const manifest = (name, extra) => {
  const deps = Object.fromEntries(Object.entries(tarball).map(([n, f]) => [n, `file:${f}`]));
  return { name, private: true, ...extra, dependencies: { ...deps, ...extra.dependencies }, overrides: Object.fromEntries(Object.keys(tarball).map((n) => [n, `$${n}`])) };
};
const install = (dir, log) => run('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: dir, log });

/* --------------------------------- static ---------------------------------- */

async function staticChecks() {
  const x = join(WORK, 'unpacked');
  for (const [name, file] of Object.entries(tarball)) {
    const dir = join(x, name.split('/')[1]);
    mkdirSync(dir, { recursive: true });
    await run('tar', ['-xzf', file, '-C', dir]);
  }
  // TypeScript's scanner finds imports, exports and requires, and not the code samples in strings and comments.
  const ts = createRequire(join(SDK, 'package.json'))('typescript');
  const outward = [];
  const undeclared = [];
  const unscoped = [];
  for (const short of readdirSync(x)) {
    const root = join(x, short, 'package');
    const pkg = json(join(root, 'package.json'));
    const declared = new Set(Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies, ...pkg.optionalDependencies }));
    for (const f of walk(root)) {
      if (/\.(m?js|cjs|d\.m?ts|d\.cts)$/.test(f)) {
        for (const { fileName: s } of ts.preProcessFile(readFileSync(f, 'utf8'), true, true).importedFiles) {
          if (s.startsWith('.')) {
            if (!resolve(dirname(f), s).startsWith(`${root}/`)) outward.push(`${pkg.name}: ${relative(root, f)} → ${s}`);
            continue;
          }
          const dep = s.startsWith('@') ? s.split('/').slice(0, 2).join('/') : s.split('/')[0];
          if (s.startsWith('node:') || builtinModules.includes(dep) || dep === pkg.name || declared.has(dep)) continue;
          undeclared.push(`${pkg.name}: ${dep} (${relative(root, f)})`);
        }
      }
      if (f.endsWith('.css')) {
        const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        for (const [, sel] of css.matchAll(/([^{}]+)\{/g)) {
          const s = sel.trim();
          if (!s || s.startsWith('@') || /^(from|to|\d+%)/.test(s)) continue;
          // :root carries only the package's own custom properties; anything else must name the package's classes or attributes.
          if (/^(?::where\()?:root\)?(\s*,|$)/.test(s)) continue;
          if (!/\.(kwf|kwfb|kw|kwwb)[-_\s.:,)[]|\.(kwf|kwfb|kw|kwwb)$|\[data-(kw|kwf|kwfb|kwwb)[-\]=]|\.react-flow/.test(s)) unscoped.push(`${pkg.name}: ${relative(root, f)}: ${s.slice(0, 80)}`);
        }
      }
    }
  }
  record('static: relative imports stay in their package', !outward.length, outward.slice(0, 5).join('; '));
  record('static: every bare import is declared', !undeclared.length, [...new Set(undeclared)].slice(0, 5).join('; '));
  record('static: stylesheets touch only their own elements', !unscoped.length, unscoped.slice(0, 5).join('; '));
}

/** No sdk devDependency that isn't also a runtime dependency gets installed through the packages. */
async function devLeaks(dir) {
  const dev = new Set();
  const runtime = new Set();
  for (const p of [join(SDK, 'package.json'), ...PACKAGES.map((d) => join(d, 'package.json'))]) {
    const j = json(p);
    for (const n of Object.keys(j.devDependencies ?? {})) dev.add(n);
    if (!j.private) for (const n of Object.keys({ ...j.dependencies, ...j.peerDependencies })) runtime.add(n);
  }
  const { out } = await run('npm', ['ls', '--all', '--json'], { cwd: dir });
  // What the app installs itself (its React types, say) shows under the packages too, as a peer they share.
  const own = new Set(Object.keys({ ...json(join(dir, 'package.json')).dependencies, ...json(join(dir, 'package.json')).devDependencies }));
  const pulled = new Map();
  const visit = (deps, via) => {
    for (const [n, d] of Object.entries(deps ?? {})) {
      // npm ls lists optional peers it didn't install as `missing`.
      if (d.missing || own.has(n) || pulled.has(n)) continue;
      pulled.set(n, via);
      visit(d.dependencies, via);
    }
  };
  for (const [n, d] of Object.entries(JSON.parse(out).dependencies ?? {})) if (n.startsWith('@kraftwizard/')) visit(d.dependencies, n);
  const leaks = [...pulled].filter(([n]) => dev.has(n) && !runtime.has(n)).map(([n, via]) => `${n} via ${via}`);
  record('static: no devDependency installed through the packages', !leaks.length, leaks.join(', '));
}

/* ---------------------------------- types ---------------------------------- */

async function types() {
  const dir = join(WORK, 'types');
  mkdirSync(dir);
  writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest('types-check', { type: 'module', dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0', '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0', typescript: '^5.6.0', '@types/node': '^20.10.0', pg: '^8.23.1', '@types/pg': '^8.23.1' } }), null, 2));
  if ((await install(dir, 'install-types')).code) return record('types: install', false, 'see logs/install-types.log');
  const esm = [];
  const cjs = [];
  for (const name of Object.keys(tarball)) {
    const pkg = json(join(dir, 'node_modules', name, 'package.json'));
    for (const [key, target] of Object.entries(pkg.exports ?? {})) {
      // Typed entries only: stylesheets and data have no types to resolve.
      if (key.includes('*') || /\.(css|json)$/.test(key) || key === './package.json' || !JSON.stringify(target).includes('"types"')) continue;
      const id = name + (key === '.' ? '' : key.slice(1));
      esm.push(`import * as m${esm.length} from '${id}';\nvoid m${esm.length};`);
      if (JSON.stringify(target).includes('"require"')) cjs.push(`import m${cjs.length} = require('${id}');\nvoid m${cjs.length};`);
    }
  }
  writeFileSync(join(dir, 'esm.ts'), `${esm.join('\n')}\n`);
  writeFileSync(join(dir, 'cjs.cts'), `${cjs.join('\n')}\n`);
  const tsc = (file, moduleResolution, skipLibCheck, log) => {
    const mod = moduleResolution === 'bundler' ? 'esnext' : moduleResolution;
    return run('npx', ['tsc', '--noEmit', '--strict', '--skipLibCheck', String(skipLibCheck), '--module', mod, '--moduleResolution', moduleResolution, '--target', 'es2022', '--lib', 'es2022,dom', '--jsx', 'react-jsx', '--types', 'node', file], { cwd: dir, log });
  };
  const errors = (out) => out.split('\n').filter((l) => /error TS\d+/.test(l));
  for (const [file, modes] of [['esm.ts', ['bundler', 'node16', 'nodenext']], ['cjs.cts', ['node16', 'nodenext']]]) {
    for (const mode of modes) {
      const { code, out } = await tsc(file, mode, true, `tsc-${mode}-${file}`);
      record(`types: ${mode}, ${file === 'esm.ts' ? `ESM (${esm.length} entries)` : `CJS (${cjs.length} entries)`}`, code === 0, errors(out).slice(0, 3).join(' | '));
    }
  }
  // Our .d.ts, and what they pull in, compile for an app that checks libraries too.
  const { out } = await tsc('esm.ts', 'nodenext', false, 'tsc-skiplibcheck-false');
  const found = errors(out);
  const xf = EXPECTED_FAILURES['types: skipLibCheck false'];
  const others = found.filter((l) => !xf?.only(l));
  if (others.length) record('types: skipLibCheck false (other errors)', false, others.slice(0, 3).join(' | '));
  record('types: skipLibCheck false', !found.length, found.slice(0, 2).join(' | '));
}

/* --------------------------------- server ---------------------------------- */

/** Spanish and French fetched for the first check, from the package as installed. */
async function server() {
  const dir = join(WORK, 'server');
  mkdirSync(dir);
  writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest('server-check', { dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' } }), null, 2));
  if ((await install(dir, 'install-server')).code) return record('server: install', false, 'see logs/install-server.log');
  const form = "{ id: 'f', version: '1', fields: [{ id: 'a', name: 'a', type: 'text', props: { required: true } }] }";
  const check = `const form = ${form};
const messages = async (locale) => (await Promise.all([1, 2, 3].map(() => validateValues(form, {}, { locale })))).map((r) => r.errors.a);
(async () => {
  const [es, fr, en] = await Promise.all([messages('es'), messages('fr-FR'), messages('en')]);
  console.log(JSON.stringify({ es, fr, en }));
})();
`;
  writeFileSync(join(dir, 'check.mjs'), `import { validateValues } from '@kraftwizard/forms-core/server/validate';\n${check}`);
  writeFileSync(join(dir, 'check.cjs'), `const { validateValues } = require('@kraftwizard/forms-core/server/validate');\n${check}`);
  const read = async (file, log) => {
    const { code, out } = await run('node', [file], { cwd: dir, log });
    try {
      return code === 0 ? JSON.parse(out.trim().split('\n').pop()) : null;
    } catch {
      return null;
    }
  };
  const same = (list, text) => Array.isArray(list) && list.length === 3 && list.every((m) => m === text);
  const EN = 'This field is required';
  for (const file of ['check.mjs', 'check.cjs']) {
    const seen = await read(file, `server-${file}`);
    record(`server: ${file} reads Spanish and French, concurrent first checks`, same(seen?.es, 'Este campo es obligatorio') && same(seen?.fr, 'Ce champ est obligatoire') && same(seen?.en, EN), JSON.stringify(seen));
  }
  // The built-in types as data, in plain Node: no React to load, and no JSX runtime.
  const catalogue = (from) => `const c = ${from};
console.log(JSON.stringify({ types: c.builtInDescriptors.length, table: c.PROPERTIES.table.length > 0, kind: c.builtInTypeFacts.table.kind }));
`;
  writeFileSync(join(dir, 'catalogue.mjs'), catalogue("await import('@kraftwizard/forms-components/catalogue')"));
  writeFileSync(join(dir, 'catalogue.cjs'), catalogue("require('@kraftwizard/forms-components/catalogue')"));
  for (const file of ['catalogue.mjs', 'catalogue.cjs']) {
    const seen = await read(file, `server-${file}`);
    record(`server: ${file} reads the field catalogue`, seen?.types > 50 && seen?.table === true && seen?.kind === 'records', JSON.stringify(seen));
  }
  // Without the file: English, and no failed submission.
  const core = join(dir, 'node_modules', '@kraftwizard', 'forms-core', 'dist');
  for (const file of ['locales.js', 'locales.cjs']) rmSync(join(core, file));
  for (const file of ['check.mjs', 'check.cjs']) {
    const seen = await read(file, `server-nolocales-${file}`);
    record(`server: ${file} falls back to English without the locales file`, same(seen?.es, EN) && same(seen?.fr, EN), JSON.stringify(seen));
  }
}

/* --------------------------------- browser --------------------------------- */

const REAL = 'app.example.test';
let browser;
async function chromium() {
  if (browser) return browser;
  const { chromium } = createRequire(join(SDK, 'package.json'))('@playwright/test');
  // A real origin, mapped to this machine: the licence check treats only localhost and loopback as development.
  browser = await chromium.launch({ args: [`--host-resolver-rules=MAP ${REAL} 127.0.0.1`] });
  return browser;
}

/** Loads a page; what's on it, and its console errors. */
async function look(url) {
  const page = await (await chromium()).newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 }).catch((e) => ({ status: () => String(e).slice(0, 80) }));
  await page.waitForTimeout(1500);
  // Then until the page stops changing: the editors load parts after first
  // paint, and a busy machine drew them after a fixed wait, so the workflow
  // editor counted 260 elements alone and 269 beside the others.
  await page
    .waitForFunction(
      () => {
        const w = window;
        const count = document.querySelectorAll('*').length;
        const now = performance.now();
        if (w.__kwSettle?.count !== count) w.__kwSettle = { count, since: now };
        return now - w.__kwSettle.since > 1000;
      },
      undefined,
      { polling: 200, timeout: 15_000 }
    )
    .catch(() => {});
  const seen = await page.evaluate(() => ({
    steps: document.querySelectorAll('.react-flow__node').length,
    workflowMark: document.querySelectorAll('.kwwb-unlicensed').length,
    formsMark: document.querySelectorAll('.kwf-license-watermark').length,
    renderer: document.querySelectorAll('#renderer input').length,
    designer: document.querySelector('#designer')?.textContent?.length ?? 0,
  }));
  return { page, status: res?.status?.(), errors, ...seen };
}

const STYLE_PROPS = ['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'margin-top', 'margin-bottom', 'padding-top', 'padding-left', 'border-top-width', 'border-top-style', 'border-radius', 'display', 'box-sizing', 'width', 'height', 'outline-style', 'text-decoration-line', 'box-shadow', 'list-style-type'];
/** Every element's computed styles under `root`, in document order, watermarks aside. */
const styles = (page, root) =>
  page.evaluate(({ root, props }) => {
    const el = document.querySelector(root);
    if (!el) return null;
    return [el, ...el.querySelectorAll('*')]
      .filter((n) => !n.closest('.kwwb-unlicensed, .kwf-license-watermark'))
      .map((n) => {
        const cs = getComputedStyle(n);
        return [`${n.tagName.toLowerCase()}.${String(n.className?.baseVal ?? n.className ?? '').split(' ')[0]}`, props.map((p) => cs.getPropertyValue(p))];
      });
  }, { root, props: STYLE_PROPS });

/* ---------------------------------- embed ---------------------------------- */

const PARTS = `'use client';
import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '@kraftwizard/forms-builder';
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';

registerAllComponents();

const schema = {
  id: 'contact',
  version: '1.0.0',
  fields: [
    { id: 'f1', name: 'email', type: 'email', props: { label: 'Email', required: true } },
    { id: 'f2', name: 'plan', type: 'select', props: { label: 'Plan', options: [{ label: 'Free', value: 'free' }, { label: 'Pro', value: 'pro' }] } },
    { id: 'f3', name: 'message', type: 'textarea', props: { label: 'Message' } },
  ],
};

const definition: WorkflowDefinition = {
  id: 'wf_demo',
  schemaVersion: 1,
  name: 'Demo',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'mail', type: 'email.send', settings: { to: 'a@example.com', subject: 'Hi', body: 'Hello' } },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'mail' }],
};

export const Renderer = () => (
  <section id="renderer" style={{ maxWidth: 480 }}>
    <KraftForm schema={schema} handlers={{ onSubmit: (v) => console.log('submitted', v) }} />
  </section>
);
export const Designer = () => (
  <section id="designer" style={{ height: 600 }}>
    <FormBuilder initialSchema={schema} autosave={false} />
  </section>
);
export const Workflows = () => (
  <section id="workflow" style={{ height: 600 }}>
    <WorkflowBuilder definition={definition} chrome="full" height="100%" />
  </section>
);
`;
/** Each page's stylesheets and parts: forms alone, the workflow editor alone, and all of it on one page. */
const PAGES = {
  forms: { css: ['@kraftwizard/forms-components/styles.css', '@kraftwizard/forms-builder/styles.css'], parts: ['Renderer', 'Designer'] },
  workflow: { css: ['@kraftwizard/workflow-builder/styles.css'], parts: ['Workflows'] },
  all: { css: ['@kraftwizard/forms-components/styles.css', '@kraftwizard/forms-builder/styles.css', '@kraftwizard/forms-themes/dark.css', '@kraftwizard/workflow-builder/styles.css'], parts: ['Renderer', 'Designer', 'Workflows'] },
};
const view = ({ css, parts }, from) => `${css.map((c) => `import '${c}';`).join('\n')}\nimport { ${parts.join(', ')} } from '${from}';\n`;
const DEV_TYPES = { typescript: '^5.6.0', '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0', '@types/node': '^20.10.0' };

async function embedApp(kind) {
  const dir = join(WORK, `embed-${kind}`);
  if (kind === 'vite') {
    write(dir, {
      'package.json': JSON.stringify(manifest('embed-vite', { type: 'module', dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' }, devDependencies: { vite: '^8.3.5', '@vitejs/plugin-react': '^5.2.0', ...DEV_TYPES } }), null, 2),
      'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['ES2022', 'DOM', 'DOM.Iterable'], module: 'ESNext', moduleResolution: 'bundler', jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: true, types: ['vite/client'] }, include: ['src'] }),
      'vite.config.ts': `import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\nexport default defineConfig({ plugins: [react()], preview: { allowedHosts: true }, build: { rollupOptions: { input: { ${Object.keys(PAGES).map((p) => `${p}: '${p}.html'`).join(', ')} } } } });\n`,
      'src/parts.tsx': PARTS,
      ...Object.fromEntries(Object.keys(PAGES).flatMap((p) => [
        [`${p}.html`, `<!doctype html><html><head><meta charset="utf-8"><title>${p}</title></head><body><div id="root"></div><script type="module" src="/src/${p}.tsx"></script></body></html>\n`],
        [`src/${p}.tsx`, `import { createRoot } from 'react-dom/client';\n${view(PAGES[p], './parts')}createRoot(document.getElementById('root')!).render(<>${PAGES[p].parts.map((x) => `<${x} />`).join('')}</>);\n`],
      ])),
    });
  } else {
    write(dir, {
      'package.json': JSON.stringify(manifest('embed-next', { dependencies: { next: '^15.5.28', react: '^19.0.0', 'react-dom': '^19.0.0' }, devDependencies: DEV_TYPES }), null, 2),
      'next.config.mjs': 'export default {};\n',
      'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['dom', 'dom.iterable', 'esnext'], strict: true, noEmit: true, esModuleInterop: true, module: 'esnext', moduleResolution: 'bundler', resolveJsonModule: true, isolatedModules: true, jsx: 'preserve', skipLibCheck: true, plugins: [{ name: 'next' }], incremental: true }, include: ['next-env.d.ts', '**/*.ts', '**/*.tsx'], exclude: ['node_modules'] }),
      'app/layout.tsx': `export default function Layout({ children }: { children: React.ReactNode }) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n`,
      'lib/parts.tsx': PARTS,
      ...Object.fromEntries(Object.keys(PAGES).flatMap((p) => [
        [`app/${p}/view.tsx`, `'use client';\n${view(PAGES[p], '../../lib/parts')}export default function View() { return <>${PAGES[p].parts.map((x) => `<${x} />`).join('')}</>; }\n`],
        [`app/${p}/page.tsx`, `import View from './view';\nexport default function Page() { return <View />; }\n`],
      ])),
    });
  }
  const name = `embed ${kind === 'vite' ? 'Vite' : 'Next.js'}`;
  if ((await install(dir, `install-embed-${kind}`)).code) return record(`${name}: install`, false, `see logs/install-embed-${kind}.log`);
  if (kind === 'vite') await devLeaks(dir);
  const build = kind === 'vite' ? await run('sh', ['-c', 'npx tsc --noEmit && npx vite build'], { cwd: dir, log: `build-embed-${kind}` }) : await run('npx', ['next', 'build'], { cwd: dir, log: `build-embed-${kind}` });
  record(`${name}: type-checks and builds`, build.code === 0, build.code ? `see logs/build-embed-${kind}.log` : '');
  if (build.code) return;
  const port = await freePort();
  const server = kind === 'vite' ? serve('npx', ['vite', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: dir, log: `serve-embed-${kind}` }) : serve('npx', ['next', 'start', '--port', String(port), '-H', '127.0.0.1'], { cwd: dir, log: `serve-embed-${kind}` });
  try {
    if (!(await up(`http://127.0.0.1:${port}/`))) return record(`${name}: serves`, false, `see logs/serve-embed-${kind}.log`);
    const path = (p) => (kind === 'vite' ? `/${p}.html` : `/${p}`);
    const want = { forms: { renderer: 1, designer: 1, steps: 0 }, workflow: { renderer: 0, designer: 0, steps: 2 }, all: { renderer: 1, designer: 1, steps: 2 } };
    const snaps = {};
    for (const [host, real] of [[REAL, true], ['localhost', false]]) {
      for (const p of Object.keys(PAGES)) {
        const seen = await look(`http://${host}:${port}${path(p)}`);
        const w = want[p];
        const problems = [
          ...seen.errors.map((e) => `console: ${e}`),
          (seen.renderer > 0) !== !!w.renderer && `form renderer ${seen.renderer ? 'shown' : 'missing'}`,
          (seen.designer > 0) !== !!w.designer && `forms builder ${seen.designer ? 'shown' : 'missing'}`,
          seen.steps !== w.steps && `${seen.steps} steps on the canvas, not ${w.steps}`,
          // Each paid builder shows its watermark on a real origin, and none on localhost.
          (seen.formsMark > 0) !== (real && !!w.designer) && `forms watermark ${seen.formsMark ? 'shown' : 'missing'}`,
          (seen.workflowMark > 0) !== (real && !!w.steps) && `workflow watermark ${seen.workflowMark ? 'shown' : 'missing'}`,
        ].filter(Boolean);
        record(`${name}: /${p} on ${host}`, !problems.length, problems.join('; '));
        if (real) snaps[p] = { renderer: await styles(seen.page, '#renderer'), designer: await styles(seen.page, '#designer'), workflow: await styles(seen.page, '#workflow') };
        await seen.page.close();
      }
    }
    // The forms and workflow stylesheets on one page change nothing the other draws.
    for (const [part, alone] of [['renderer', 'forms'], ['designer', 'forms'], ['workflow', 'workflow']]) {
      const a = snaps[alone][part];
      const b = snaps.all[part];
      const diffs = [];
      if (!a || !b || a.length !== b.length) diffs.push(`element count ${a?.length} alone, ${b?.length} with everything`);
      else a.forEach(([tag, vals], i) => vals.forEach((v, j) => v !== b[i][1][j] && diffs.push(`${tag} ${STYLE_PROPS[j]}: ${v} → ${b[i][1][j]}`)));
      record(`${name}: ${part} styles the same alone and beside the others`, !diffs.length, diffs.slice(0, 4).join('; '));
    }
  } finally {
    await stop(server);
  }
}

/* --------------------------------- examples -------------------------------- */

/** Copies an example out of the repo and points it at the tarballs, as an app that installed them would be. */
function rewire(example) {
  const dest = join(WORK, example);
  cpSync(join(SDK, 'examples', example), dest, { recursive: true, filter: (p) => !/\/(node_modules|dist|\.next|\.build)(\/|$)/.test(p) });
  const pkg = json(join(dest, 'package.json'));
  for (const [k, v] of Object.entries(pkg.scripts ?? {})) pkg.scripts[k] = v.replace('node ../../packages/workflow-builder/scripts/build-css.mjs && ', '');
  writeFileSync(join(dest, 'package.json'), JSON.stringify(manifest(pkg.name ?? example, pkg), null, 2));
  const edit = (f, fn) => existsSync(join(dest, f)) && writeFileSync(join(dest, f), fn(readFileSync(join(dest, f), 'utf8')));
  // Each example resolves the packages to their sources with aliases and tsconfig paths; an app has neither.
  edit('vite.config.ts', (s) => s.replace(/\n\s*alias: \[[\s\S]*?\],/, '').replace(/\nconst (packages|source) = [^\n]*/g, ''));
  edit('next.config.mjs', () => 'export default {};\n');
  edit('scripts/build.mjs', (s) => s.replace(/\n\s*alias: \{[^\n]*\},/, ''));
  edit('tsconfig.json', (s) => {
    const t = JSON.parse(s);
    const paths = Object.fromEntries(Object.entries(t.compilerOptions.paths ?? {}).filter(([k]) => !k.startsWith('@kraftwizard/')));
    if (Object.keys(paths).length) t.compilerOptions.paths = paths;
    else delete t.compilerOptions.paths;
    return JSON.stringify(t, null, 2);
  });
  // What still reaches into the sdk, comments aside.
  const left = walk(dest).filter((f) => !f.endsWith('.md') && /\.\.\/\.\.\/(packages|shared|scripts)\b/.test(readFileSync(f, 'utf8').replace(/^\s*(\/\/|\*).*$/gm, '')));
  return { dest, left };
}

/** Publishes the Next.js example's lead workflow through its UI, which turns its webhook route on. */
async function publishNext(origin) {
  const page = await (await chromium()).newPage({ viewport: { width: 1400, height: 1000 } });
  try {
    await page.goto(origin, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /^Publish/ }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const published = page.waitForResponse((r) => r.url().includes('/publish') && r.request().method() === 'POST', { timeout: 20_000 });
    await dialog.getByRole('button', { name: /^Publish/ }).click();
    return (await published).status();
  } finally {
    await page.close();
  }
}

async function example(name) {
  const { dest, left } = rewire(name);
  record(`${name}: nothing points into the sdk`, !left.length, left.map((f) => relative(dest, f)).join(', '));
  if ((await install(dest, `install-${name}`)).code) return record(`${name}: install`, false, `see logs/install-${name}.log`);
  const tsc = await run('npx', ['tsc', '--noEmit', '-p', '.'], { cwd: dest, log: `tsc-${name}` });
  record(`${name}: type-checks`, tsc.code === 0, tsc.out.split('\n').filter((l) => l.includes('error TS')).slice(0, 2).join(' | '));
  const build = await run('npm', ['run', 'build'], { cwd: dest, log: `build-${name}` });
  record(`${name}: builds`, build.code === 0, build.code ? `see logs/build-${name}.log` : '');
  if (build.code) return;
  const port = await freePort();
  const viteEnv = { __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: REAL };
  const server = {
    'workflow-vite': () => serve('npx', ['vite', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: dest, env: viteEnv, log: `serve-${name}` }),
    'workflow-inbox': () => serve('npx', ['vite', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: dest, env: viteEnv, log: `serve-${name}` }),
    'workflow-next': () => serve('npx', ['next', 'start', '--port', String(port), '-H', '127.0.0.1'], { cwd: dest, log: `serve-${name}` }),
    'workflow-orbit': () => serve('node', ['scripts/dev.mjs'], { cwd: dest, env: { PORT: String(port) }, log: `serve-${name}` }),
  }[name]();
  try {
    if (!(await up(`http://127.0.0.1:${port}/`, 180_000))) return record(`${name}: serves`, false, `see logs/serve-${name}.log`);
    const editor = name === 'workflow-vite' || name === 'workflow-next';
    for (const [host, real] of [[REAL, true], ['localhost', false]]) {
      const seen = await look(`http://${host}:${port}/`);
      await seen.page.close();
      const problems = [
        seen.status !== 200 && `status ${seen.status}`,
        ...seen.errors.map((e) => `console: ${e}`),
        editor && !seen.steps && 'no steps on the canvas',
        editor && (seen.workflowMark > 0) !== real && `workflow watermark ${seen.workflowMark ? 'shown' : 'missing'}`,
      ].filter(Boolean);
      record(`${name}: loads on ${host}`, !problems.length, problems.join('; '));
    }
    const hook = async (path) => {
      const r = await run('node', ['scripts/send-webhook.mjs'], { cwd: dest, env: { WEBHOOK_URL: `http://localhost:${port}${path}` }, log: `webhook-${name}` });
      return r.out.trim().split('\n').pop() ?? '';
    };
    if (name === 'workflow-orbit') {
      const said = await hook('/hooks/acme/wf_support_request');
      record(`${name}: takes a signed webhook`, said.startsWith('202'), said);
    }
    if (name === 'workflow-next') {
      const status = await publishNext(`http://localhost:${port}/`).catch((e) => String(e).slice(0, 120));
      record(`${name}: publishes from the editor`, status === 200, String(status));
      const said = await hook('/api/hooks/acme/wf_leads');
      record(`${name}: takes a signed webhook once published`, said.startsWith('202'), said);
    }
  } finally {
    await stop(server);
  }
}

/* ----------------------------------- run ----------------------------------- */

const cleanup = async () => {
  await Promise.all([...children].map(stop));
  await browser?.close().catch(() => undefined);
  if (!KEEP) rmSync(WORK, { recursive: true, force: true });
};
process.on('SIGINT', () => void cleanup().then(() => process.exit(130)));

try {
  console.log(`Consumer smoke test in ${WORK}`);
  await pack();
  record('pack: every published package', true, Object.keys(tarball).join(', '));
  if (ONLY.has('static')) await staticChecks();
  // The installs are the slow part, and independent: the projects run side by side, their servers one at a time.
  const jobs = [];
  if (ONLY.has('types')) jobs.push(types());
  if (ONLY.has('server')) jobs.push(server());
  if (ONLY.has('embed')) jobs.push((async () => { await embedApp('vite'); await embedApp('next'); })());
  if (ONLY.has('examples')) jobs.push((async () => { for (const e of ['workflow-vite', 'workflow-inbox', 'workflow-next', 'workflow-orbit']) await example(e); })());
  await Promise.all(jobs);
} catch (e) {
  record('consumer smoke test', false, e instanceof Error ? e.message : String(e));
} finally {
  console.log(KEEP ? `\nKept: ${WORK}; logs in ${LOGS}` : `\nLogs in ${LOGS}${LOGS.startsWith(WORK) ? ', deleted with the projects: pass --keep or --logs to look at them' : ''}`);
  await cleanup();
}

const failed = results.filter((r) => !r.ok);
const expected = results.filter((r) => r.xfail);
console.log(`\n${results.length - failed.length - expected.length} passed, ${expected.length} expected to fail, ${failed.length} failed.`);
process.exit(failed.length ? 1 : 0);
