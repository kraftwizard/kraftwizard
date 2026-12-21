#!/usr/bin/env node
/**
 * Install the packed tarballs into throwaway apps and prove they work.
 *
 * Everything else in this repo runs against the *source*, resolved through
 * tsconfig paths. That means every check can pass while the published artifact
 * is unusable — which is exactly the state this repo was in: `npm pack` on
 * `@kraftwizard/forms-core` produced a 605-byte tarball, and nothing noticed.
 *
 * This is the only check that exercises what a consumer actually gets:
 * `exports` maps, `.d.cts` files, `file:` dependencies, the `"use client"`
 * banner, whether a form renders with a visible label, and whether the
 * workflow editor draws a workflow and dry-runs it.
 *
 * Four apps, because they fail differently:
 *   - **Vite + React**  — a plain bundler. Catches broken `exports` and
 *     bundled-duplicate React.
 *   - **Next.js App Router** — catches a missing `"use client"` directive,
 *     which is a hard error there and invisible everywhere else.
 *   - **Vue** and **Angular** — the editor as a custom element (EMB-09), with
 *     each framework's own property and event bindings.
 *
 * `SMOKE_REACT=19` builds both on React 19 instead of 18. Installs resolve
 * peers strictly, so a dependency whose peer range leaves out that React
 * fails here rather than as a warning in a consumer's install: qrcode.react 3
 * did, for every React 19 app.
 *
 * Third-party code is pinned: each app installs with `npm ci` from a lockfile
 * committed under `scripts/smoke/locks/`, and with no install scripts. It
 * used to install `next@^15`, `vite@^5.4` and their trees fresh on every
 * run, scripts and all. The tarballs sit at fixed paths in each app and their
 * entries carry no integrity, so a rebuilt package installs against the same
 * lock. After a dependency change — of a package here or of an app — run
 * `SMOKE_UPDATE_LOCKS=1 npm run smoke` (for each `SMOKE_REACT`) and commit the
 * locks; in CI a missing or stale lock fails the run.
 */

import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** Package folder → published name. */
const PACKAGES = {
  core: '@kraftwizard/forms-core',
  components: '@kraftwizard/forms-components',
  themes: '@kraftwizard/forms-themes',
  expressions: '@kraftwizard/expressions',
  'sanitize-dompurify': '@kraftwizard/sanitize-dompurify',
  builder: '@kraftwizard/forms-builder',
  'workflow-core': '@kraftwizard/workflow-core',
  'workflow-builder': '@kraftwizard/workflow-builder',
};
const REACT_MAJOR = process.env.SMOKE_REACT ?? '18';
const REACT = REACT_MAJOR === '18' ? '^18.3.1' : `^${REACT_MAJOR}.0.0`;
const QUIET = ['--no-audit', '--no-fund', '--loglevel=error', '--ignore-scripts'];
const LOCKS = join(root, 'scripts', 'smoke', 'locks');
const UPDATE_LOCKS = Boolean(process.env.SMOKE_UPDATE_LOCKS);

const run = (cmd, args, cwd, env) =>
  execFileSync(cmd, args, {
    cwd,
    stdio: 'pipe',
    encoding: 'utf8',
    // npm ls --all on an app with both builders prints more than the 1 MB default.
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ...env },
  });

// ---------------------------------------------------------------- tarballs
console.log('Packing…');
const workspace = mkdtempSync(join(tmpdir(), 'kraftwizard-smoke-'));
const tarballs = {};

for (const [folder, name] of Object.entries(PACKAGES)) {
  const dir = join(root, 'packages', folder);
  for (const stale of readdirSync(dir).filter((f) => f.endsWith('.tgz'))) {
    rmSync(join(dir, stale));
  }
  const file = run('npm', ['pack', '--silent', '--pack-destination', workspace], dir).trim().split('\n').pop();
  if (!file || !existsSync(join(workspace, file))) throw new Error(`npm pack produced no tarball for ${name}`);
  tarballs[name] = join(workspace, file);
}

console.log(`  ${Object.keys(tarballs).length} tarballs in ${workspace}\n`);

/** A workflow whose canvas and dry run are unambiguous: a manual start, a Set variable and a dry-run Slack message. */
const WORKFLOW = `{
  id: 'wf_smoke', schemaVersion: 1, name: 'Smoke',
  nodes: [
    { id: 'start', type: 'trigger.manual', name: 'Start', settings: { inputs: 'email' }, x: 0, y: 0 },
    { id: 'tag', type: 'util.set', name: 'Tag the lead', settings: { name: 'tag', value: '{{start.email | domain}}' }, x: 0, y: 130 },
    { id: 'slack', type: 'slack.message', name: 'Tell sales', settings: { connection: 'c1', channel: '#sales', message: 'New lead from {{vars.tag}}' }, x: 0, y: 260 },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'tag' }, { id: 'e2', from: 'tag', to: 'slack' }],
}`;

/** A form schema whose rendered output is unambiguous. */
const SCHEMA = `{
  id: 'smoke', version: '1.0.0',
  fields: [
    { id: 'f1', name: 'email', type: 'email', props: { label: 'Email address' } },
    { id: 'f2', name: 'plan', type: 'text', props: { label: 'Plan' } },
    { id: 'f3', name: 'seats', type: 'number', props: { label: 'Seats' },
      conditions: [{ when: { field: 'plan', operator: 'equals', value: 'team' },
                     then: { action: 'show' }, else: { action: 'hide' } }] },
  ],
}`;

const failures = [];

/** The style nonce of the Vite app's Content-Security-Policy. */
const STYLE_NONCE = 'smoke-style-nonce';

/**
 * Put the tarballs an app needs at fixed paths inside it and return its
 * dependency specs for them: the lockfile records those paths, so they must
 * not carry a version or a temporary directory.
 */
function placeTarballs(dir, names) {
  mkdirSync(join(dir, 'tarballs'), { recursive: true });
  return Object.fromEntries(
    names.map((name) => {
      const short = name.replace(/^@kraftwizard\//, '');
      copyFileSync(tarballs[name], join(dir, 'tarballs', `${short}.tgz`));
      return [name, `file:tarballs/${short}.tgz`];
    })
  );
}

/**
 * Install an app's dependencies from its committed lockfile, or write that
 * lockfile when asked to (or when there is none, outside CI).
 */
function install(dir, app) {
  const lock = join(LOCKS, `${app}-react${REACT_MAJOR}.json`);
  if (UPDATE_LOCKS || (!existsSync(lock) && !process.env.CI)) {
    run('npm', ['install', ...QUIET, '--strict-peer-deps'], dir);
    const written = JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8'));
    // A local tarball changes with every build; its entry keeps the path only.
    for (const entry of Object.values(written.packages)) {
      if (String(entry.resolved ?? '').startsWith('file:')) delete entry.integrity;
    }
    mkdirSync(LOCKS, { recursive: true });
    writeFileSync(lock, `${JSON.stringify(written, null, 2)}\n`);
    console.log(`  wrote ${lock.replace(`${root}/`, '')}`);
    return;
  }
  if (!existsSync(lock)) {
    throw new Error(`No smoke lockfile at ${lock}. Run SMOKE_UPDATE_LOCKS=1 SMOKE_REACT=${REACT_MAJOR} npm run smoke and commit it.`);
  }
  copyFileSync(lock, join(dir, 'package-lock.json'));
  // A package here or an app that changed its dependencies since the lock was
  // written: npm ci refuses the lock, or installs a tree npm ls finds wanting.
  const stale = (error) => {
    const output = `${error.stdout ?? ''}\n${error.stderr ?? ''}`;
    const reason = output.split('\n').find((line) => /Missing:|Invalid:|missing|invalid/.test(line))?.replace(/^npm error\s*/, '');
    return new Error(
      `The smoke lockfile ${lock.replace(`${root}/`, '')} is out of date${reason ? ` (${reason.trim()})` : ''}. ` +
        `Run SMOKE_UPDATE_LOCKS=1 SMOKE_REACT=${REACT_MAJOR} npm run smoke and commit it.`
    );
  };
  try {
    run('npm', ['ci', ...QUIET], dir);
    run('npm', ['ls', '--all'], dir);
  } catch (error) {
    throw stale(error);
  }
}

// ------------------------------------------------------------------- Vite
function viteApp() {
  const dir = join(workspace, 'vite-app');
  mkdirSync(dir, { recursive: true });

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: 'smoke-vite',
        private: true,
        type: 'module',
        scripts: { build: 'vite build' },
        dependencies: {
          react: REACT,
          'react-dom': REACT,
          // Every package, and the map's optional peer, so every entry point
          // can be loaded below. expressions and sanitize-dompurify were packed
          // and never installed.
          ...placeTarballs(dir, Object.values(PACKAGES)),
          '@react-google-maps/api': '^2.20.4',
          // The workflow runtime's ./postgres entry needs its optional peer to load.
          pg: '^8.13.0',
        },
        devDependencies: { vite: '^5.4.0', '@vitejs/plugin-react': '^4.3.0' },
      },
      null,
      2
    )
  );

  writeFileSync(
    join(dir, 'vite.config.js'),
    `import react from '@vitejs/plugin-react';
export default { plugins: [react()], logLevel: 'error' };`
  );

  // A strict policy without 'unsafe-eval': the libraries never compile code
  // from data (TRU-01). Inline style attributes are React's own.
  writeFileSync(
    join(dir, 'index.html'),
    // <style> elements only with the page's nonce: the forms' popups add
    // some, and `nonce` on <KraftForm> and <FormBuilder> must reach them.
    // Chromium reports a blocked one as a console error, which fails the run.
    `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'nonce-${STYLE_NONCE}'; style-src-attr 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'">` +
      '<div id="root"></div><script type="module" src="/main.jsx"></script>'
  );

  writeFileSync(
    join(dir, 'main.jsx'),
    `import { createRoot } from 'react-dom/client';
import { KraftForm, defineField, getFieldKey, setExpressionEvaluator } from '@kraftwizard/forms-core';
import { registerAllComponents, builtInFieldTypes } from '@kraftwizard/forms-components';
import { themeNames } from '@kraftwizard/forms-themes';
import { evaluateExpression } from '@kraftwizard/expressions';
import { sanitize } from '@kraftwizard/sanitize-dompurify';
import { FormBuilder } from '@kraftwizard/forms-builder';
import { validate } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-themes/dark.css';
import '@kraftwizard/forms-builder/styles.css';
import '@kraftwizard/workflow-builder/styles.css';

registerAllComponents();
setExpressionEvaluator(evaluateExpression);

// Touch each package's real API; these run in the browser below.
if (builtInFieldTypes.length < 50) throw new Error('registry looks empty');
if (themeNames.length !== 5) throw new Error('themes missing');
if (getFieldKey({ id: 'a', name: 'b', type: 'text' }) !== 'b') throw new Error('getFieldKey wrong');
defineField({ id: 'x', name: 'x', type: 'textarea', props: { rows: 3 } });

const workflow = ${WORKFLOW};
if (!validate(workflow).issues.every((i) => i.code === 'field.required')) throw new Error('workflow-core validate looks wrong');

const schema = ${SCHEMA};
schema.fields.push(
  { id: 'f4', name: 'doubled', type: 'number', props: { label: 'Doubled' }, computed: { expression: '21 * 2' } },
  { id: 'f5', type: 'html', props: { content: '<p><strong>Sanitized markup</strong><img src=x onerror="window.__smokeXss = 1"></p>' } },
  { id: 'f6', name: 'size', type: 'select', props: { label: 'Company size', options: ['1-10', '11-50'] } }
);

createRoot(document.getElementById('root')).render(
  <>
    <KraftForm schema={schema} sanitize={sanitize} nonce="${STYLE_NONCE}" handlers={{ onSubmit: (v) => console.log('submitted ' + JSON.stringify(v)) }} />
    <div style={{ height: 600 }}>
      <FormBuilder sanitize={sanitize} nonce="${STYLE_NONCE}" autosave={false} />
    </div>
    <WorkflowBuilder definition={workflow} height={600} />
  </>
);`
  );

  console.log(`Vite + React ${REACT_MAJOR}…`);
  install(dir, 'vite');
  run('npm', ['run', 'build'], dir);

  // The bundle must contain the label text, or the components did not render.
  const assets = join(dir, 'dist', 'assets');
  const bundled = readdirSync(assets)
    .filter((f) => f.endsWith('.js'))
    .map((f) => readFileSync(join(assets, f), 'utf8'))
    .join('');

  if (!bundled.includes('Email address')) failures.push('vite: schema labels missing from bundle');

  const css = readdirSync(assets).filter((f) => f.endsWith('.css'));
  if (css.length === 0) failures.push('vite: no CSS emitted — styles.css did not resolve');

  console.log('  built');
  return dir;
}

/**
 * Serve a built app from its own origin, open it in Chromium and run checks
 * on what rendered. Page errors, console errors and any request to another
 * origin are failures too (TRU-08: no telemetry, no phone-home).
 */
async function inChromium(label, files, checks) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
  const server = createServer((req, res) => {
    const path = join(files, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
    if (!path.startsWith(files) || !existsSync(path)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': types[path.slice(path.lastIndexOf('.'))] ?? 'application/octet-stream' });
    res.end(readFileSync(path));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    const origin = () => `http://127.0.0.1:${server.address().port}`;
    page.on('request', (request) => {
      const url = request.url();
      if (!url.startsWith(origin()) && !url.startsWith('data:') && !url.startsWith('blob:')) errors.push(`request to another origin: ${url}`);
    });
    await page.goto(`${origin()}/`);
    const expect = async (what, check) => {
      try {
        if (!(await check())) failures.push(`${label} (browser): ${what}`);
      } catch (error) {
        failures.push(`${label} (browser): ${what} — ${error.message.split('\n')[0]}`);
      }
    };
    await checks(page, expect);
    for (const error of errors) failures.push(`${label} (browser): ${error}`);
  } finally {
    await browser.close();
    server.close();
  }
  console.log('  rendered in Chromium');
}

/**
 * Open the Vite build in a real browser and look at what rendered. The build
 * alone proved little: its runtime checks never ran, and finding "Email
 * address" in the bundle found the app's own source.
 */
async function renderVite(dir) {
  await inChromium('vite', join(dir, 'dist'), async (page, expect) => {
    await expect('the form renders its labelled fields', async () => {
      await page.getByLabel('Email address').waitFor({ timeout: 15000 });
      return page.getByLabel('Plan').isVisible();
    });
    await expect('a computed field shows its value', async () => (await page.getByLabel('Doubled').inputValue()) === '42');
    await expect('HTML renders through the sanitizer, without its handler', async () => {
      await page.locator('.kwf-html-content strong', { hasText: 'Sanitized markup' }).waitFor({ timeout: 5000 });
      return (await page.evaluate(() => window.__smokeXss)) === undefined;
    });
    await expect('the form takes input, shows a field by its rule, and submits its values', async () => {
      const form = page.locator('form.kwf-form').first();
      await form.getByLabel('Email address').fill('ada@example.com');
      await form.getByLabel('Plan').fill('team');
      await form.getByLabel('Seats').fill('3');
      const submitted = page.waitForEvent('console', { predicate: (m) => m.text().startsWith('submitted '), timeout: 10000 });
      // The schema has no button: the form draws its own.
      await form.getByRole('button', { name: 'Submit', exact: true }).click();
      const values = JSON.parse((await submitted).text().slice('submitted '.length));
      return values.email === 'ada@example.com' && values.plan === 'team' && values.seats === 3 && values.doubled === 42;
    });
    await expect('a select list opens under a CSP that allows styles only with the nonce', async () => {
      await page.locator('form.kwf-form').first().getByRole('combobox', { name: 'Company size' }).click();
      await page.getByRole('option', { name: '11-50' }).click();
      return (await page.locator('form.kwf-form').first().getByRole('combobox', { name: 'Company size' }).textContent())?.includes('11-50');
    });
    await expect('the designer renders', async () => {
      await page.locator('.kwf-builder').waitFor({ timeout: 15000 });
      return true;
    });
    await expect('the designer adds a field from the palette and previews it', async () => {
      const builder = page.locator('.kwf-builder');
      await builder.getByTitle('Text — click to add, or drag onto the canvas', { exact: true }).click();
      await builder.locator('.kwf-canvas-fields .kwf-field').first().waitFor({ timeout: 10000 });
      await builder.getByRole('button', { name: 'Preview', exact: true }).click();
      const preview = page.getByRole('dialog');
      await preview.locator('.kwf-field input').first().waitFor({ timeout: 10000 });
      await preview.locator('.kwf-field input').first().fill('typed in the preview');
      const typed = (await preview.locator('.kwf-field input').first().inputValue()) === 'typed in the preview';
      // Closed again: a modal left open covers the checks after this one.
      await page.keyboard.press('Escape');
      await preview.waitFor({ state: 'hidden', timeout: 10000 });
      return typed;
    });
    await expect('the workflow builder draws its steps, scoped and with React Flow’s attribution', async () => {
      await page.locator('.kw-root .kwwb-node', { hasText: 'Tell sales' }).waitFor({ timeout: 15000 });
      return (await page.locator('.kw-root .react-flow__attribution').count()) === 1;
    });
    // jsdom computes no styles: a focus ring another rule hides only shows here (EMB-29).
    await expect('a focused toolbar button shows its focus ring', async () => {
      await page.locator('.kw-root button[aria-label="More"]').focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      return page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none');
    });
    // jsdom has no layout: a menu cut to one row by its containing block only shows here.
    await expect('the toolbar’s More menu shows all its items', async () => {
      await page.locator('.kw-root button[aria-label="More"]').click();
      const box = await page.locator('.kwwb-menu').boundingBox();
      await page.keyboard.press('Escape');
      return (box?.height ?? 0) > 150;
    });
    await expect('a dry test run succeeds in the browser', async () => {
      await page.locator('.kwwb-run-btn').click();
      await page.locator('.kwwb-node.is-success', { hasText: 'Tell sales' }).waitFor({ timeout: 15000 });
      return true;
    });
    // Connections only render with measured handles, so their names and keys are checked here (EMB-29).
    await expect('a connection is named, and Enter then Delete removes it from the keyboard', async () => {
      const edge = page.locator('.kw-root .react-flow__edge[data-id="e2"]');
      if ((await edge.getAttribute('aria-label')) !== 'Connection from Tag the lead to Tell sales') return false;
      await edge.focus();
      await page.keyboard.press('Enter');
      // Selecting redraws the connection; the editor puts focus back on it before the next key.
      await page.waitForFunction(() => document.activeElement?.getAttribute('data-id') === 'e2', null, { timeout: 2000 });
      await page.keyboard.press('Delete');
      await edge.waitFor({ state: 'detached', timeout: 5000 });
      return true;
    });
  });
}

/**
 * The same checks for `<kw-workflow-builder>` in a framework app (EMB-09):
 * it draws the workflow with French strings, its kw-select event reaches the
 * framework's own state, and the handle's methods work on the element.
 */
async function renderElementApp(label, files) {
  await inChromium(label, files, async (page, expect) => {
    await expect('the element draws the workflow, in French', async () => {
      await page.locator('kw-workflow-builder .kwwb-node', { hasText: 'Tell sales' }).waitFor({ timeout: 15000 });
      return (await page.locator('kw-workflow-builder [aria-label="Annuler"]').count()) > 0;
    });
    await expect('a kw-select event reaches the app', async () => {
      await page.locator('kw-workflow-builder .kwwb-node', { hasText: 'Tell sales' }).click();
      await page.locator('#selected', { hasText: 'slack' }).waitFor({ timeout: 5000 });
      return true;
    });
    await expect('the handle’s methods are the element’s', async () =>
      page.evaluate(() => document.querySelector('kw-workflow-builder').getDefinition().nodes.length === 3)
    );
  });
}

/**
 * Load every published entry point the way consumers do: `require` for
 * the CommonJS build and `import` for the ES one. Types resolving (attw)
 * says nothing about whether the code runs.
 */
function loadEveryEntry(dir) {
  for (const name of Object.values(PACKAGES)) {
    const manifest = JSON.parse(readFileSync(join(dir, 'node_modules', name, 'package.json'), 'utf8'));
    for (const [subpath, target] of Object.entries(manifest.exports ?? {})) {
      if (typeof target !== 'object' || subpath.endsWith('.json')) continue;
      const specifier = subpath === '.' ? manifest.name : `${manifest.name}/${subpath.slice(2)}`;
      for (const [condition, code] of [
        ['require', `require(${JSON.stringify(specifier)})`],
        ['import', `await import(${JSON.stringify(specifier)})`],
      ]) {
        if (!target[condition]) continue;
        try {
          run(process.execPath, condition === 'import' ? ['--input-type=module', '-e', code] : ['-e', code], dir);
        } catch (error) {
          failures.push(`${condition} ${specifier}: ${String(error.stderr ?? error.message).split('\n').find((l) => /Error/.test(l)) ?? 'failed'}`);
        }
      }
    }
  }
  console.log('  every entry point loads with require and import\n');
}

// ---------------------------------------------------------------- Next.js
function nextApp() {
  const dir = join(workspace, 'next-app');
  mkdirSync(join(dir, 'app'), { recursive: true });

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: 'smoke-next',
        private: true,
        scripts: { build: 'next build' },
        dependencies: {
          next: '^15.0.0',
          react: REACT,
          'react-dom': REACT,
          ...placeTarballs(dir, ['@kraftwizard/forms-core', '@kraftwizard/forms-components', '@kraftwizard/forms-builder', '@kraftwizard/expressions', '@kraftwizard/workflow-core', '@kraftwizard/workflow-builder']),
        },
      },
      null,
      2
    )
  );

  writeFileSync(join(dir, 'next.config.js'), 'module.exports = {};');

  writeFileSync(
    join(dir, 'app', 'layout.jsx'),
    `import '@kraftwizard/forms-components/styles.css';
export default function L({ children }) { return <html><body>{children}</body></html>; }`
  );

  // Registration is a side effect and must run on the client, so it lives in a
  // client module — the normal consumer shape.
  writeFileSync(
    join(dir, 'app', 'register.jsx'),
    `'use client';
import { registerAllComponents } from '@kraftwizard/forms-components';
registerAllComponents();
export function RegisterComponents() { return null; }`
  );

  // NO 'use client' here, and no next/dynamic({ ssr: false }).
  //
  // This page is a **server component** that imports `<KraftForm>` from the
  // published bundle and renders it. It builds only if that bundle carries the
  // "use client" banner itself — otherwise Next rejects the import outright.
  // Before the banner existed, the demo needed a `next/dynamic({ ssr: false })`
  // workaround for exactly this.
  writeFileSync(
    join(dir, 'app', 'page.jsx'),
    `import { KraftForm } from '@kraftwizard/forms-core';
import { RegisterComponents } from './register';

export default function Page() {
  return (
    <>
      <RegisterComponents />
      <KraftForm schema={${SCHEMA}} />
    </>
  );
}`
  );

  mkdirSync(join(dir, 'app', 'designer'), { recursive: true });
  writeFileSync(
    join(dir, 'app', 'designer', 'page.jsx'),
    `'use client';
import { FormBuilder } from '@kraftwizard/forms-builder';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-builder/styles.css';

registerAllComponents();

export default function Designer() { return <FormBuilder onSave={() => {}} />; }`
  );

  // The workflow editor from a server component page: builds only if its
  // bundle carries "use client" itself.
  mkdirSync(join(dir, 'app', 'workflow'), { recursive: true });
  writeFileSync(
    join(dir, 'app', 'workflow', 'page.jsx'),
    `import { WorkflowBuilder } from '@kraftwizard/workflow-builder';
import '@kraftwizard/workflow-builder/styles.css';

export default function Workflow() { return <WorkflowBuilder definition={${WORKFLOW}} height={600} />; }`
  );

  // A route handler, prerendered at build time, calling the server entries.
  // From the main entries — client modules — these calls would be client
  // references that cannot run here, and the build would fail.
  mkdirSync(join(dir, 'app', 'api', 'check'), { recursive: true });
  writeFileSync(
    join(dir, 'app', 'api', 'check', 'route.js'),
    `import { validateSchema } from '@kraftwizard/forms-core/server';
import { verifyLicense } from '@kraftwizard/forms-builder/server';
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

export const dynamic = 'force-static';

export async function GET() {
  const { valid } = validateSchema({ id: 'x', version: '1', fields: [] });
  const licence = await verifyLicense(undefined, 'localhost');
  const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });
  const run = await runtime.test(${WORKFLOW}, { email: 'ada@example.com' }, { tenantId: 'smoke' });
  return Response.json({ valid, licence: licence.state, workflow: run.status });
}`
  );

  console.log(`Next.js 15 App Router, React ${REACT_MAJOR}…`);
  install(dir, 'next');
  try {
    run('npm', ['run', 'build'], dir, { NEXT_TELEMETRY_DISABLED: '1' });
  } catch (error) {
    const output = (error.stdout ?? '') + (error.stderr ?? '');
    failures.push(`next: build failed\n${output.split('\n').slice(-40).join('\n')}`);
    return;
  }

  if (!existsSync(join(dir, '.next'))) failures.push('next: no .next output');
  const body = join(dir, '.next', 'server', 'app', 'api', 'check.body');
  const answer = existsSync(body) ? readFileSync(body, 'utf8') : '';
  if (!answer.includes('"valid":true') || !answer.includes('"licence":"licensed"') || !answer.includes('"workflow":"succeeded"')) {
    failures.push(`next: the route handler did not run the server entries (${answer || 'no output'})`);
  }
  console.log('  built, and a route handler ran the server entries\n');
}

// -------------------------------------------------------- Vue and Angular
/** The tarballs a non-React app needs for the editor element; React and React DOM are still its peers. */
const ELEMENT_TARBALLS = ['@kraftwizard/forms-core', '@kraftwizard/forms-components', '@kraftwizard/expressions', '@kraftwizard/workflow-core', '@kraftwizard/workflow-builder'];
const CSP =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'">`;

/** Vue 3 with a single-file component, as a Vue team writes one: properties bound with `:`, events with `@`. */
function vueApp() {
  const dir = join(workspace, 'vue-app');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: 'smoke-vue',
        private: true,
        type: 'module',
        scripts: { build: 'vite build' },
        dependencies: { vue: '^3.5.0', react: REACT, 'react-dom': REACT, ...placeTarballs(dir, ELEMENT_TARBALLS) },
        devDependencies: { vite: '^5.4.0', '@vitejs/plugin-vue': '^5.2.0' },
      },
      null,
      2
    )
  );
  writeFileSync(
    join(dir, 'vite.config.js'),
    `import vue from '@vitejs/plugin-vue';
export default { plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('kw-') } } })], logLevel: 'error' };`
  );
  writeFileSync(join(dir, 'index.html'), `${CSP}<div id="app"></div><script type="module" src="/src/main.js"></script>`);
  writeFileSync(
    join(dir, 'src', 'main.js'),
    `import { createApp } from 'vue';
import { defineWorkflowElements } from '@kraftwizard/workflow-builder/element';
import '@kraftwizard/workflow-builder/styles.css';
import App from './App.vue';

defineWorkflowElements();
createApp(App).mount('#app');`
  );
  writeFileSync(
    join(dir, 'src', 'App.vue'),
    `<script setup>
import { ref } from 'vue';
import fr from '@kraftwizard/workflow-builder/locales/fr';

const workflow = ${WORKFLOW};
const selected = ref('');
</script>

<template>
  <p id="selected">{{ selected }}</p>
  <kw-workflow-builder :definition="workflow" :messages="fr" locale="fr" height="600" @kw-select="selected = $event.detail" />
</template>`
  );
  console.log(`Vue 3 + custom element, React ${REACT_MAJOR}…`);
  install(dir, 'vue');
  run('npm', ['run', 'build'], dir);
  console.log('  built');
  return dir;
}

/** Angular, standalone and zoneless, built with the Angular CLI: [property] bindings and (kw-select) events. */
function angularApp() {
  const dir = join(workspace, 'angular-app');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: 'smoke-angular',
        private: true,
        scripts: { build: 'ng build' },
        dependencies: {
          '@angular/common': '^20.0.0',
          '@angular/compiler': '^20.0.0',
          '@angular/core': '^20.0.0',
          '@angular/platform-browser': '^20.0.0',
          rxjs: '~7.8.0',
          tslib: '^2.3.0',
          react: REACT,
          'react-dom': REACT,
          ...placeTarballs(dir, ELEMENT_TARBALLS),
        },
        devDependencies: { '@angular/build': '^20.0.0', '@angular/cli': '^20.0.0', '@angular/compiler-cli': '^20.0.0', typescript: '~5.8.0' },
      },
      null,
      2
    )
  );
  writeFileSync(
    join(dir, 'angular.json'),
    JSON.stringify({
      version: 1,
      cli: { analytics: false },
      projects: {
        smoke: {
          projectType: 'application',
          root: '',
          sourceRoot: 'src',
          architect: {
            build: {
              builder: '@angular/build:application',
              options: {
                outputPath: { base: 'dist', browser: '' },
                index: 'src/index.html',
                browser: 'src/main.ts',
                tsConfig: 'tsconfig.json',
                styles: ['@kraftwizard/workflow-builder/styles.css'],
                // Critical-CSS inlining adds an onload handler, which the strict policy refuses.
                optimization: { scripts: true, styles: { minify: true, inlineCritical: false }, fonts: false },
              },
            },
          },
        },
      },
    })
  );
  writeFileSync(
    join(dir, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: { target: 'ES2022', module: 'ES2022', moduleResolution: 'bundler', lib: ['ES2022', 'dom'], strict: true, skipLibCheck: true, experimentalDecorators: true },
      files: ['src/main.ts'],
    })
  );
  writeFileSync(join(dir, 'src', 'index.html'), `<!doctype html><html><head>${CSP}<base href="/"></head><body><app-root></app-root></body></html>`);
  writeFileSync(
    join(dir, 'src', 'main.ts'),
    `import { Component, CUSTOM_ELEMENTS_SCHEMA, provideZonelessChangeDetection, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { defineWorkflowElements } from '@kraftwizard/workflow-builder/element';
import fr from '@kraftwizard/workflow-builder/locales/fr';

defineWorkflowElements();

@Component({
  selector: 'app-root',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: \`<p id="selected">{{ selected() }}</p>
    <kw-workflow-builder [definition]="workflow" [messages]="fr" locale="fr" height="600" (kw-select)="selected.set($any($event).detail)"></kw-workflow-builder>\`,
})
class App {
  workflow = ${WORKFLOW};
  fr = fr;
  selected = signal('');
}

bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] }).catch((error) => console.error(error));`
  );
  console.log(`Angular 20 + custom element, React ${REACT_MAJOR}…`);
  install(dir, 'angular');
  run('npm', ['run', 'build'], dir, { NG_CLI_ANALYTICS: 'false' });
  console.log('  built');
  return dir;
}

// ------------------------------------------------------------------ sandbox
/**
 * The Run code sandbox (TRU-15) from a scratch install of the packed core with
 * its exact optional peers: the child program, the permission flags and the
 * paths it may read only line up for real here, not when tests run from source.
 */
function sandboxApp() {
  const dir = join(workspace, 'sandbox-app');
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: 'smoke-sandbox',
        private: true,
        type: 'module',
        dependencies: { ...placeTarballs(dir, ['@kraftwizard/expressions', '@kraftwizard/workflow-core']), 'quickjs-emscripten-core': '0.32.0', '@jitl/quickjs-wasmfile-release-sync': '0.32.0' },
      },
      null,
      2
    )
  );
  writeFileSync(
    join(dir, 'check.mjs'),
    `import { createCodeSandbox } from '@kraftwizard/workflow-core/sandbox';
const box = createCodeSandbox();
const ok = await box.run('return { total: input.n * 2, net: typeof fetch, proc: typeof process, req: typeof require };', { n: 21 });
const loop = await box.run('for (;;) {}', {}, { timeoutMs: 300 });
const bomb = await createCodeSandbox({ memoryMb: 16 }).run('const a = []; for (;;) a.push(new Array(1e5).fill(1));', {}, { timeoutMs: 5000 });
const awaited = await box.run('return (async () => { await null; return 42; })();', {});
const topLevel = await box.run('const a = await Promise.resolve(2); return a;', {});
const stuck = await box.run('return new Promise(() => { while (true) {} });', {}, { timeoutMs: 300 });
process.stdout.write(JSON.stringify({ ok, loop, bomb, awaited, topLevel, stuck }));`
  );
  console.log('Run code sandbox, from the packed package…');
  install(dir, 'sandbox');
  const r = JSON.parse(run(process.execPath, ['check.mjs'], dir));
  if (!r.ok.ok || r.ok.value !== JSON.stringify({ total: 42, net: 'undefined', proc: 'undefined', req: 'undefined' })) failures.push(`sandbox: the code did not run alone (${JSON.stringify(r.ok)})`);
  if (r.loop.ok || r.loop.error.name !== 'TimeoutError') failures.push(`sandbox: an endless loop was not stopped (${JSON.stringify(r.loop)})`);
  if (r.bomb.ok) failures.push('sandbox: a memory bomb was not stopped');
  if (!r.awaited.ok || r.awaited.value !== '42') failures.push(`sandbox: an awaited result was not settled (${JSON.stringify(r.awaited)})`);
  if (!r.topLevel.ok || r.topLevel.value !== '2') failures.push(`sandbox: top-level await did not work (${JSON.stringify(r.topLevel)})`);
  if (r.stuck.ok || r.stuck.error.name !== 'TimeoutError') failures.push(`sandbox: a promise stopped at the deadline was not a timeout (${JSON.stringify(r.stuck)})`);
  console.log('  ran, alone, within its limits\n');
}

try {
  const vite = viteApp();
  loadEveryEntry(vite);
  await renderVite(vite);
  nextApp();
  await renderElementApp('vue', join(vueApp(), 'dist'));
  await renderElementApp('angular', join(angularApp(), 'dist'));
  sandboxApp();
} catch (error) {
  failures.push(error.message);
} finally {
  if (!process.env.KEEP_SMOKE_WORKSPACE) rmSync(workspace, { recursive: true, force: true });
  else console.log(`Workspace kept at ${workspace}`);
}

if (failures.length) {
  console.error(`${failures.length} smoke-test failure(s):\n`);
  for (const f of failures) console.error(`  ✗ ${f}\n`);
  process.exit(1);
}

console.log('The scratch apps install, build and render the library.');
