// @vitest-environment node
/**
 * The example apps (DEV-10). Their own node_modules aren't installed in CI,
 * so this checks what can be checked without them:
 *
 * - every `.ts` / `.tsx` file of each example compiles with the example's
 *   own tsconfig, against the packages' sources (its `paths`), with Next.js,
 *   Vite, React and pg types from the workspace's node_modules;
 * - the Next.js example's backend — example (b), a multi-tenant embed —
 *   runs in Node through its route functions: save, publish, a signed
 *   webhook, the run, the runs list, live test runs, run actions, each
 *   account's connections, and the server-side checks of permissions,
 *   allowlists and the editor's context.
 *
 * examples-orbit.test.ts drives example (a) on Postgres, and
 * examples-inbox.test.ts example (c).
 *
 * The examples are imported dynamically so this package's own `tsc` doesn't
 * compile them with its settings; the first check compiles them with theirs.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { signWebhook, type RunEvent, type RunRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';

const SDK = resolve(import.meta.dirname, '../../..');
const EXAMPLES = ['examples/workflow-vite', 'examples/workflow-next', 'examples/workflow-orbit', 'examples/workflow-inbox'];
const SKIP = new Set(['node_modules', '.next', 'dist', '.vite', '.build']);

function sourcesOf(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (SKIP.has(e.name)) return [];
    const path = join(dir, e.name);
    if (e.isDirectory()) return sourcesOf(path);
    return /\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts') ? [path] : [];
  });
}

/** Compiles an example with its own tsconfig; returns its diagnostics. */
function typecheck(example: string): { files: string[]; errors: string[]; resolvedToSources: boolean } {
  const dir = join(SDK, example);
  const read = ts.readConfigFile(join(dir, 'tsconfig.json'), ts.sys.readFile);
  if (read.error) return { files: [], errors: [ts.flattenDiagnosticMessageText(read.error.messageText, '\n')], resolvedToSources: false };
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, dir);
  const options: ts.CompilerOptions = { ...parsed.options, noEmit: true, incremental: false, composite: false, tsBuildInfoFile: undefined };
  const files = sourcesOf(dir);
  const program = ts.createProgram(files, options);
  const mine = new Set(files);
  const errors = [
    // "No inputs were found" can't happen with the files given explicitly.
    ...parsed.errors.filter((d) => d.code !== 18003).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')),
    ...ts
      .getPreEmitDiagnostics(program)
      .filter((d) => !d.file || mine.has(d.file.fileName))
      .map((d) =>
        d.file
          ? `${relative(SDK, d.file.fileName)}:${d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1} ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`
          : ts.flattenDiagnosticMessageText(d.messageText, '\n')
      ),
  ];
  // The packages must come from this repository's sources, not a published or built copy.
  const loaded = program.getSourceFiles().map((f) => f.fileName);
  const resolvedToSources = loaded.includes(join(SDK, 'packages/workflow-core/src/index.ts')) && !loaded.some((f) => /\/packages\/[^/]+\/dist\//.test(f));
  return { files, errors, resolvedToSources };
}

describe('example apps compile (DEV-10)', () => {
  for (const example of EXAMPLES) {
    it(`${example} type-checks against the packages' sources`, () => {
      expect(existsSync(join(SDK, example, 'package.json'))).toBe(true);
      const { files, errors, resolvedToSources } = typecheck(example);
      expect(files.length).toBeGreaterThan(3);
      expect(errors).toEqual([]);
      expect(resolvedToSources).toBe(true);
    }, 120_000);

    it(`${example} declares every type library its tsconfig names`, () => {
      // Here they're hoisted from the sdk's own dependencies; a copy of the example installs only its own.
      const config = ts.readConfigFile(join(SDK, example, 'tsconfig.json'), ts.sys.readFile).config as { compilerOptions?: { types?: string[] } };
      const pkg = JSON.parse(readFileSync(join(SDK, example, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
      const declared = new Set(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }));
      const missing = (config.compilerOptions?.types ?? []).filter((t) => !declared.has(`@types/${t}`) && !declared.has(t.split('/')[0]));
      expect(missing).toEqual([]);
    });
  }
});

/* ------------------------- the Next.js example's backend ------------------------- */

const NEXT = join(SDK, 'examples/workflow-next');

interface Routes {
  getWorkflow(r: Request, p: { id: string }): Promise<Response>;
  saveDraft(r: Request, p: { id: string }): Promise<Response>;
  publish(r: Request, p: { id: string }): Promise<Response>;
  versions(r: Request, p: { id: string }): Promise<Response>;
  activate(r: Request, p: { id: string }): Promise<Response>;
  deactivate(r: Request, p: { id: string }): Promise<Response>;
  testRun(r: Request, p: { id: string }): Promise<Response>;
  listRuns(r: Request): Promise<Response>;
  getRun(r: Request, p: { runId: string }): Promise<Response>;
  actOnRun(r: Request, p: { runId: string }): Promise<Response>;
  webhook(r: Request, p: { tenantId: string; workflowId: string }): Promise<Response>;
  listConnections(r: Request): Promise<Response>;
  createConnection(r: Request): Promise<Response>;
  testConnection(r: Request, p: { id: string }): Promise<Response>;
}
interface Account {
  tenantId: string;
  user: string;
  allowedSteps: string[] | null;
  permissions: { edit: boolean; test: boolean; publish: boolean; actOnRuns: boolean; viewRuns?: boolean };
  connectionFlow: 'own' | 'dialog';
}
interface Example {
  runtime: { drain(): Promise<number> };
  notifications: Array<{ team: string; message: string; runId: string }>;
  chat: Array<{ tenantId: string; workspace: string; channel: string; message: string }>;
}

async function load() {
  const path = (f: string) => join(NEXT, f);
  const backend = (await import(/* @vite-ignore */ path('lib/backend.ts'))) as { createExample(): Example; DEV_WEBHOOK_SECRET: string };
  const routes = (await import(/* @vite-ignore */ path('lib/routes.ts'))) as { createRoutes(app: Example, accountOf?: (r: Request) => Account): Routes };
  const account = (await import(/* @vite-ignore */ path('lib/account.ts'))) as { ACCOUNTS: Record<string, Account> };
  const workflow = (await import(/* @vite-ignore */ path('lib/workflow.ts'))) as { SAMPLE_INPUT: unknown; WORKFLOW_ID: string };
  const app = backend.createExample();
  return { app, routes: routes.createRoutes(app), createRoutes: routes.createRoutes, secret: backend.DEV_WEBHOOK_SECRET, acme: account.ACCOUNTS.acme, globex: account.ACCOUNTS.globex, ...workflow };
}

const API = 'http://localhost:4191/api';
const send = (url: string, method: string, body?: unknown) =>
  new Request(`${API}${url}`, { method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

async function signed(url: string, body: string, secret: string, id = `msg_${Math.random().toString(36).slice(2)}`) {
  const timestamp = Math.floor(Date.now() / 1000);
  return new Request(`${API}${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(timestamp), 'webhook-signature': await signWebhook(secret, id, timestamp, body) },
    body,
  });
}

describe('the Next.js example backend (DEV-10)', () => {
  it('saves, publishes, starts a run from a signed webhook and lists it', async () => {
    const { app, routes, secret, WORKFLOW_ID: id } = await load();
    const hook = { tenantId: 'acme', workflowId: id };

    const loaded = (await (await routes.getWorkflow(send(`/workflows/${id}`, 'GET'), { id })).json()) as { definition: WorkflowDefinition; revision: number };
    expect(loaded.definition.id).toBe(id);

    // Save, then a stale save is a conflict carrying the newer draft.
    const edited = { ...loaded.definition, name: 'Route website leads' };
    const saved = await routes.saveDraft(send(`/workflows/${id}`, 'PUT', { definition: edited, baseRevision: loaded.revision }), { id });
    expect(saved.status).toBe(200);
    const { revision } = (await saved.json()) as { revision: number };
    expect(revision).toBe(loaded.revision + 1);
    const stale = await routes.saveDraft(send(`/workflows/${id}`, 'PUT', { definition: loaded.definition, baseRevision: loaded.revision }), { id });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ conflict: true, revision, theirs: { name: 'Route website leads' } });

    // Nothing listens before publishing.
    const body = JSON.stringify({ name: 'Grace Hopper', email: 'grace@example.com', company: 'Navy' });
    expect((await routes.webhook(await signed(`/hooks/acme/${id}`, body, secret), hook)).status).toBe(404);

    const published = await routes.publish(send(`/workflows/${id}/publish`, 'POST', { definition: edited, note: 'First version' }), { id });
    expect(published.status).toBe(200);
    expect(await published.json()).toMatchObject({ version: 1 });
    const versions = (await (await routes.versions(send(`/workflows/${id}/versions`, 'GET'), { id })).json()) as Array<{ version: number; active: boolean; note: string }>;
    expect(versions).toMatchObject([{ version: 1, active: true, note: 'First version' }]);

    // A signed delivery starts a run; the same delivery again starts nothing; a bad signature is refused.
    const delivery = await signed(`/hooks/acme/${id}`, body, secret, 'msg_1');
    const accepted = await routes.webhook(delivery, hook);
    expect(accepted.status).toBe(202);
    const { runId } = (await accepted.json()) as { runId: string };
    expect((await routes.webhook(await signed(`/hooks/acme/${id}`, body, secret, 'msg_1'), hook)).status).toBe(200);
    expect((await routes.webhook(await signed(`/hooks/acme/${id}`, body, 'whsec_d3Jvbmc='), hook)).status).toBe(401);

    await app.runtime.drain();

    const detail = (await (await routes.getRun(send(`/runs/${runId}`, 'GET'), { runId })).json()) as { run: RunRecord; definition: WorkflowDefinition; events: RunEvent[] };
    expect(detail.run).toMatchObject({ status: 'succeeded', mode: 'production', version: 1 });
    expect(detail.run.steps.notify?.status).toBe('succeeded');
    expect(detail.definition.version).toBe(1);
    expect(detail.events.map((e) => e.type)).toContain('run.succeeded');
    expect(app.notifications).toEqual([expect.objectContaining({ team: 'sales', message: 'New lead: Grace Hopper at Navy', runId })]);

    const list = (await (await routes.listRuns(send(`/runs?workflowId=${id}&mode=production&status=succeeded&range=day`, 'GET'))).json()) as { runs: RunRecord[] };
    expect(list.runs.map((r) => r.id)).toEqual([runId]);

    // Turned off, the route stops listening.
    expect((await routes.deactivate(send(`/workflows/${id}/activation`, 'DELETE'), { id })).status).toBe(200);
    expect((await routes.webhook(await signed(`/hooks/acme/${id}`, body, secret), hook)).status).toBe(404);
    expect((await routes.activate(send(`/workflows/${id}/activation`, 'PUT', { version: 1 }), { id })).status).toBe(200);
    expect((await routes.webhook(await signed(`/hooks/acme/${id}`, body, secret), hook)).status).toBe(202);
  });

  it('streams a live test run as newline-delimited JSON', async () => {
    const { app, routes, SAMPLE_INPUT, WORKFLOW_ID: id } = await load();
    const { definition } = (await (await routes.getWorkflow(send(`/workflows/${id}`, 'GET'), { id })).json()) as { definition: WorkflowDefinition };
    const res = await routes.testRun(send(`/workflows/${id}/test-runs`, 'POST', { definition, input: SAMPLE_INPUT, outcomes: {}, pins: {}, mode: 'live' }), { id });
    expect(res.headers.get('content-type')).toBe('application/x-ndjson');
    const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l) as { event?: RunEvent; run?: RunRecord; error?: string });
    expect(lines.filter((l) => l.event?.type === 'step.succeeded').map((l) => l.event!.nodeId)).toEqual(['lead', 'check', 'notify']);
    expect(lines.at(-1)?.run).toMatchObject({ status: 'succeeded', mode: 'test', testMode: 'live' });
    // Live: the app's own step really ran.
    expect(app.notifications).toHaveLength(1);
  });

  it('approves a waiting run through the run actions', async () => {
    const { app, routes, secret, WORKFLOW_ID: id } = await load();
    const { definition } = (await (await routes.getWorkflow(send(`/workflows/${id}`, 'GET'), { id })).json()) as { definition: WorkflowDefinition };
    const withApproval: WorkflowDefinition = {
      ...definition,
      nodes: [...definition.nodes.filter((n) => n.id !== 'check'), { id: 'approve', type: 'approval.request', settings: { approver: 'sales@acme.example', message: 'Take {{lead.body.company}}?' } }],
      edges: [
        { id: 'a1', from: 'lead', to: 'approve' },
        { id: 'a2', from: 'approve', to: 'notify', port: 'approved' },
        { id: 'a3', from: 'approve', to: 'tag', port: 'rejected' },
      ],
    };
    expect((await routes.publish(send(`/workflows/${id}/publish`, 'POST', { definition: withApproval }), { id })).status).toBe(200);
    const res = await routes.webhook(await signed(`/hooks/acme/${id}`, JSON.stringify({ name: 'Ada', company: 'Acme' }), secret), { tenantId: 'acme', workflowId: id });
    const { runId } = (await res.json()) as { runId: string };
    await app.runtime.drain();
    const waiting = (await (await routes.getRun(send(`/runs/${runId}`, 'GET'), { runId })).json()) as { run: RunRecord };
    expect(waiting.run).toMatchObject({ status: 'waiting', waiting: { kind: 'approval' } });

    const approved = await routes.actOnRun(send(`/runs/${runId}`, 'POST', { action: 'approve' }), { runId });
    expect(approved.status).toBe(200);
    await app.runtime.drain();
    const done = (await (await routes.getRun(send(`/runs/${runId}`, 'GET'), { runId })).json()) as { run: RunRecord };
    expect(done.run.status).toBe('succeeded');
    expect(done.run.steps.notify?.status).toBe('succeeded');
    // A decided approval can't be decided again.
    expect((await routes.actOnRun(send(`/runs/${runId}`, 'POST', { action: 'reject' }), { runId })).status).toBe(409);
  });

  it('checks permissions and the plan’s allowlist on the server', async () => {
    const { app, createRoutes, acme, WORKFLOW_ID: id } = await load();
    const viewer = createRoutes(app, () => ({ ...acme, permissions: { edit: false, test: false, publish: false, actOnRuns: false } }));
    const { definition } = (await (await viewer.getWorkflow(send(`/workflows/${id}`, 'GET'), { id })).json()) as { definition: WorkflowDefinition };
    expect((await viewer.saveDraft(send(`/workflows/${id}`, 'PUT', { definition, baseRevision: null }), { id })).status).toBe(403);
    expect((await viewer.publish(send(`/workflows/${id}/publish`, 'POST', { definition }), { id })).status).toBe(403);
    expect((await viewer.testRun(send(`/workflows/${id}/test-runs`, 'POST', { definition, input: {} }), { id })).status).toBe(403);
    expect((await viewer.actOnRun(send('/runs/run_x', 'POST', { action: 'cancel' }), { runId: 'run_x' })).status).toBe(403);

    // Acme's plan has no HTTP request step: publishing one is refused even if the editor was bypassed.
    const { routes } = { routes: createRoutes(app) };
    const outside = { ...definition, nodes: [...definition.nodes, { id: 'call', type: 'http.request', settings: { method: 'GET', url: 'https://example.com' } }], edges: [...definition.edges, { id: 'e9', from: 'tag', to: 'call' }] };
    const refused = await routes.publish(send(`/workflows/${id}/publish`, 'POST', { definition: outside }), { id });
    expect(refused.status).toBe(422);
    expect(JSON.stringify(await refused.json())).toContain('step.notAllowed');
  });
  it('keeps each account’s connections apart, makes them by each account’s flow, and checks the editor’s context against the session', async () => {
    const { app, createRoutes, acme, globex } = await load();
    const asAcme = createRoutes(app, () => acme);
    const asGlobex = createRoutes(app, () => globex);
    const list = async (routes: Routes, query: string) => routes.listConnections(send(`/connections?${query}`, 'GET'));

    const acmes = await (await list(asAcme, 'type=chat&tenantId=acme')).json();
    expect(acmes).toEqual([
      { id: 'conn_acme_chat', label: 'Acme HQ', via: 'Chat · signed in', status: 'ok' },
      { id: 'conn_acme_chat_old', label: 'Acme (old workspace)', via: 'Chat · signed in', status: 'needs_reauth' },
    ]);
    expect(await (await list(asGlobex, 'type=chat&tenantId=globex')).json()).toEqual([]);
    // An editor whose context names another account is refused, whatever it asks for.
    expect((await list(asGlobex, 'type=chat&tenantId=acme')).status).toBe(403);

    // Globex uses the editor's own dialog: the key stays on the server.
    const dialog = { type: 'chat', auth: 'apiKey', label: 'Globex chat', values: { in: 'header', name: 'X-Chat-Key', value: 'gx_secret_1' }, context: { tenantId: 'globex' } };
    const created = await asGlobex.createConnection(send('/connections', 'POST', dialog));
    expect(created.status).toBe(200);
    const text = await created.text();
    expect(text).not.toContain('gx_secret_1');
    expect(JSON.parse(text)).toMatchObject({ id: expect.stringMatching(/^conn_globex_chat_/), label: 'Globex chat', status: 'ok' });
    expect(await (await list(asGlobex, 'type=chat')).json()).toEqual([JSON.parse(text)]);
    expect(await (await list(asAcme, 'type=chat')).json()).toHaveLength(2);
    expect((await asGlobex.createConnection(send('/connections', 'POST', { ...dialog, values: { in: 'header', name: 'X', value: '' } }))).status).toBe(422);
    expect((await asGlobex.createConnection(send('/connections', 'POST', { ...dialog, context: { tenantId: 'acme' } }))).status).toBe(403);

    // Acme connects through this app's own sign-in (onRequestConnection), which also reconnects.
    expect((await asAcme.createConnection(send('/connections', 'POST', { type: 'chat', auth: 'bearer', values: { token: 'x' } }))).status).toBe(400);
    expect(await (await asAcme.testConnection(send('/connections/conn_acme_chat_old/test', 'POST', {}), { id: 'conn_acme_chat_old' })).json()).toMatchObject({ ok: false });
    const reconnected = await asAcme.createConnection(send('/connections', 'POST', { type: 'chat', flow: 'authorize', reconnect: 'conn_acme_chat_old', context: { tenantId: 'acme' } }));
    expect(await reconnected.json()).toMatchObject({ id: 'conn_acme_chat_old', status: 'ok' });
    expect(await (await asAcme.testConnection(send('/connections/conn_acme_chat_old/test', 'POST', {}), { id: 'conn_acme_chat_old' })).json()).toMatchObject({ ok: true });
    // Testing another account's connection finds nothing.
    expect(await (await asGlobex.testConnection(send('/connections/conn_acme_chat/test', 'POST', {}), { id: 'conn_acme_chat' })).json()).toMatchObject({ ok: false });

    // Without edit, no new connections; without test, no testing them.
    const viewer = createRoutes(app, () => ({ ...acme, permissions: { edit: false, test: false, publish: false, actOnRuns: false, viewRuns: false } }));
    expect((await viewer.createConnection(send('/connections', 'POST', { type: 'chat', flow: 'authorize' }))).status).toBe(403);
    expect((await viewer.testConnection(send('/connections/conn_acme_chat/test', 'POST', {}), { id: 'conn_acme_chat' })).status).toBe(403);
    // Without viewRuns, no runs.
    expect((await viewer.listRuns(send('/runs', 'GET'))).status).toBe(403);
    expect((await viewer.getRun(send('/runs/run_x', 'GET'), { runId: 'run_x' })).status).toBe(403);
  });

  it('runs the chat step with the account’s own connection, and never another account’s', async () => {
    const { app, createRoutes, acme, globex, SAMPLE_INPUT, WORKFLOW_ID: id } = await load();
    const asAcme = createRoutes(app, () => acme);
    const asGlobex = createRoutes(app, () => globex);
    const { definition } = (await (await asAcme.getWorkflow(send(`/workflows/${id}`, 'GET'), { id })).json()) as { definition: WorkflowDefinition };
    const withChat = (connection: string): WorkflowDefinition => ({
      ...definition,
      nodes: [...definition.nodes, { id: 'chat', type: 'app.postToChat', settings: { connection, channel: '#sales', message: 'Lead: {{lead.body.name}}' } }],
      edges: [...definition.edges, { id: 'e9', from: 'notify', to: 'chat' }],
    });
    const testRun = async (routes: Routes, def: WorkflowDefinition) => {
      const res = await routes.testRun(send(`/workflows/${id}/test-runs`, 'POST', { definition: def, input: SAMPLE_INPUT, outcomes: {}, pins: {}, mode: 'live' }), { id });
      const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l) as { run?: RunRecord; error?: string });
      return lines.at(-1)!;
    };

    const ok = await testRun(asAcme, withChat('conn_acme_chat'));
    expect(ok.run).toMatchObject({ status: 'succeeded' });
    expect(app.chat).toEqual([expect.objectContaining({ tenantId: 'acme', workspace: 'Acme HQ', channel: '#sales', message: 'Lead: Ada Lovelace' })]);

    // Globex naming Acme's connection gets nothing: the runtime asks for it in Globex's account only.
    const theirs = await testRun(asGlobex, withChat('conn_acme_chat'));
    expect(theirs.run).toMatchObject({ status: 'failed' });
    expect(theirs.run?.steps.chat?.attempts.at(-1)?.error?.code).toBe('connection.missing');
    expect(app.chat).toHaveLength(1);

    // A connection that lost access fails the step, and stays flagged for the picker.
    const stale = await testRun(asAcme, withChat('conn_acme_chat_old'));
    expect(stale.run?.steps.chat?.attempts.at(-1)?.error?.code).toBe('chat.auth');
    expect(await (await asAcme.listConnections(send('/connections?type=chat', 'GET'))).json()).toContainEqual(expect.objectContaining({ id: 'conn_acme_chat_old', status: 'needs_reauth' }));
  });

  it('applies each account’s plan and role on the server, not only in the editor', async () => {
    const { app, createRoutes, globex, SAMPLE_INPUT, WORKFLOW_ID: id } = await load();
    const asGlobex = createRoutes(app, () => globex);
    const { definition } = (await (await asGlobex.getWorkflow(send(`/workflows/${id}`, 'GET'), { id })).json()) as { definition: WorkflowDefinition };
    // Globex's role may edit and test, not publish or act on runs.
    expect((await asGlobex.saveDraft(send(`/workflows/${id}`, 'PUT', { definition, baseRevision: null }), { id })).status).toBe(200);
    expect((await asGlobex.publish(send(`/workflows/${id}/publish`, 'POST', { definition }), { id })).status).toBe(403);
    expect((await asGlobex.actOnRun(send('/runs/run_x', 'POST', { action: 'retry' }), { runId: 'run_x' })).status).toBe(403);
    // Its plan has no approvals: a test run with one is refused, even with the editor bypassed.
    const approval: WorkflowDefinition = {
      ...definition,
      nodes: [...definition.nodes, { id: 'approve', type: 'approval.request', settings: { approver: 'hank@globex.example' } }],
      edges: [...definition.edges, { id: 'e9', from: 'tag', to: 'approve' }],
    };
    const res = await asGlobex.testRun(send(`/workflows/${id}/test-runs`, 'POST', { definition: approval, input: SAMPLE_INPUT, outcomes: {}, pins: {}, mode: 'live' }), { id });
    const last = JSON.parse((await res.text()).trim().split('\n').at(-1)!) as { run?: RunRecord; error?: string };
    expect(last.run).toBeUndefined();
    expect(last.error).toContain('“Request approval” isn’t available');
  });
});
