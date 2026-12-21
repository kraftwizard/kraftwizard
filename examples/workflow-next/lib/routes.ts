/**
 * The HTTP layer: one function per route, from a web `Request` to a
 * `Response`. The files under `app/api` only forward to these, so the tests
 * can call them without Next.js.
 *
 * Every route reads the account from the session (`currentAccount`) and
 * checks its permissions here: the editor hiding a button is not enough.
 * The editor's `context` comes back on its loaders' requests; it is checked
 * against the session, never trusted in its place.
 */
import { InvalidDefinitionError, RunStateError, TokenError } from '@kraftwizard/workflow-core';
import type { HostContext, NewConnection, RunListLoadRequest, TestRunRequest } from '@kraftwizard/workflow-builder';
import { ACCOUNTS, currentAccount, type Account } from './account';
import { ConflictError, NotFoundError, type Example, type RunAction } from './backend';
import { ConnectionError } from './connections';

type Permission = keyof Account['permissions'];
const ACTIONS: RunAction[] = ['retry', 'cancel', 'pause', 'resume', 'approve', 'reject'];

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** Turns the backend's errors into status codes. */
async function respond(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof ConflictError) return json(err.conflict, 409);
    if (err instanceof NotFoundError) return json({ error: err.message }, 404);
    if (err instanceof InvalidDefinitionError) return json({ error: err.message, issues: err.issues }, 422);
    if (err instanceof RunStateError || err instanceof TokenError) return json({ error: err.message }, 409);
    if (err instanceof ConnectionError) return json({ error: err.message }, 422);
    throw err;
  }
}

export function createRoutes(app: Example, accountOf: (request: Request) => Account = currentAccount) {
  /**
   * The signed-in account, or a 403 response when it lacks the permission
   * or the editor's context names another account (a tab left open after
   * switching, say).
   */
  const allow = (request: Request, permission?: Permission, context?: HostContext | null): Account | Response => {
    const account = accountOf(request);
    // As in the editor, `viewRuns` is on unless it's false.
    const allowed = !permission || (permission === 'viewRuns' ? account.permissions.viewRuns !== false : account.permissions[permission]);
    if (!allowed) return json({ error: `This account can’t ${permission}` }, 403);
    const tenantId = context?.tenantId ?? new URL(request.url).searchParams.get('tenantId');
    if (tenantId && tenantId !== account.tenantId) return json({ error: 'This editor is signed in to another account; reload it' }, 403);
    return account;
  };

  return {
    /** GET /api/workflows/:id — the draft and its revision. */
    getWorkflow: (request: Request, { id }: { id: string }) =>
      respond(async () => {
        const account = allow(request);
        if (account instanceof Response) return account;
        return json(await app.getWorkflow(account.tenantId, id));
      }),

    /** PUT /api/workflows/:id — save the draft; 409 with the conflict when someone saved first. */
    saveDraft: (request: Request, { id }: { id: string }) =>
      respond(async () => {
        const account = allow(request, 'edit');
        if (account instanceof Response) return account;
        const body = (await request.json()) as { definition: unknown; baseRevision: string | number | null; force?: boolean };
        return json(await app.saveDraft(account.tenantId, id, body.definition, { baseRevision: body.baseRevision, force: !!body.force, by: account.user }));
      }),

    /** POST /api/workflows/:id/publish — publish the next version and make it active. */
    publish: (request: Request, { id }: { id: string }) =>
      respond(async () => {
        const account = allow(request, 'publish');
        if (account instanceof Response) return account;
        const body = (await request.json()) as { definition: unknown; note?: string };
        return json(await app.publish(account.tenantId, id, body.definition, { note: body.note ?? '', by: account.user }));
      }),

    /** GET /api/workflows/:id/versions */
    versions: (request: Request, { id }: { id: string }) =>
      respond(async () => {
        const account = allow(request);
        if (account instanceof Response) return account;
        return json(await app.versions(account.tenantId, id));
      }),

    /** PUT /api/workflows/:id/activation `{ version }` — make a version active (or roll back). */
    activate: (request: Request, { id }: { id: string }) =>
      respond(async () => {
        const account = allow(request, 'publish');
        if (account instanceof Response) return account;
        const { version } = (await request.json()) as { version: number };
        await app.activate(account.tenantId, id, Number(version), account.user);
        return json({ ok: true });
      }),

    /** DELETE /api/workflows/:id/activation — turn the workflow off. */
    deactivate: (request: Request, { id }: { id: string }) =>
      respond(async () => {
        const account = allow(request, 'publish');
        if (account instanceof Response) return account;
        await app.deactivate(account.tenantId, id, account.user);
        return json({ ok: true });
      }),

    /**
     * POST /api/workflows/:id/test-runs — a live test run, streamed as
     * newline-delimited JSON: `{ "event": … }` lines while it runs, then
     * `{ "run": … }` or `{ "error": … }`.
     */
    testRun: (request: Request, { id }: { id: string }) =>
      respond(async () => {
        const account = allow(request, 'test');
        if (account instanceof Response) return account;
        const body = (await request.json()) as TestRunRequest;
        if ((body.definition as { id?: unknown })?.id !== id) return json({ error: 'This test run is for another workflow' }, 400);
        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const send = (message: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(message)}\n`));
            try {
              send({ run: await app.testRun(account.tenantId, body, (event) => send({ event })) });
            } catch (err) {
              send({ error: err instanceof Error ? err.message : String(err) });
            }
            controller.close();
          },
        });
        return new Response(stream, { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } });
      }),

    /** GET /api/runs?workflowId&status&mode&version&trigger&range&cursor — one page of runs. */
    listRuns: (request: Request) =>
      respond(async () => {
        const account = allow(request, 'viewRuns');
        if (account instanceof Response) return account;
        const p = new URL(request.url).searchParams;
        const version = p.get('version');
        const query: Partial<RunListLoadRequest> & { workflowId?: string } = {
          workflowId: p.get('workflowId') ?? undefined,
          status: (p.get('status') ?? 'all') as RunListLoadRequest['status'],
          mode: (p.get('mode') ?? 'all') as RunListLoadRequest['mode'],
          version: version && version !== 'all' ? Number(version) : 'all',
          trigger: p.get('trigger') ?? 'all',
          range: (p.get('range') ?? 'ever') as RunListLoadRequest['range'],
          cursor: p.get('cursor'),
        };
        return json(await app.listRuns(account.tenantId, query));
      }),

    /** GET /api/runs/:runId — the run, its version's definition and its events. */
    getRun: (request: Request, { runId }: { runId: string }) =>
      respond(async () => {
        const account = allow(request, 'viewRuns');
        if (account instanceof Response) return account;
        return json(await app.getRun(account.tenantId, runId));
      }),

    /** POST /api/runs/:runId `{ action }` — retry, cancel, pause, resume, approve or reject. */
    actOnRun: (request: Request, { runId }: { runId: string }) =>
      respond(async () => {
        const account = allow(request, 'actOnRuns');
        if (account instanceof Response) return account;
        const { action } = (await request.json()) as { action: RunAction };
        if (!ACTIONS.includes(action)) return json({ error: `Unknown action ${action}` }, 400);
        return json(await app.act(account.tenantId, runId, action, account.user));
      }),

    /** GET /api/connections?type&tenantId — the account's connections of a type, for the editor's picker. No secrets. */
    listConnections: (request: Request) =>
      respond(async () => {
        const account = allow(request);
        if (account instanceof Response) return account;
        return json(app.connections.list(account.tenantId, new URL(request.url).searchParams.get('type') ?? ''));
      }),

    /**
     * POST /api/connections — New connection and Reconnect. With `auth` and
     * `values`, from the editor's own dialog (`connections.create`); with
     * `flow: 'authorize'`, this app's own sign-in (`onRequestConnection`).
     */
    createConnection: (request: Request) =>
      respond(async () => {
        const body = (await request.json()) as Partial<NewConnection> & { flow?: 'authorize'; context?: HostContext };
        const account = allow(request, 'edit', body.context);
        if (account instanceof Response) return account;
        if (body.flow === 'authorize') return json(app.connections.authorize(account.tenantId, String(body.type), body.reconnect));
        if (account.connectionFlow !== 'dialog') return json({ error: 'This account connects through its own sign-in' }, 400);
        return json(app.connections.create(account.tenantId, body as NewConnection));
      }),

    /** POST /api/connections/:id/test — the picker's Test. */
    testConnection: (request: Request, { id }: { id: string }) =>
      respond(async () => {
        const body = (await request.json().catch(() => ({}))) as { context?: HostContext };
        const account = allow(request, 'test', body.context);
        if (account instanceof Response) return account;
        return json(app.connections.test(account.tenantId, id));
      }),

    /** POST /api/session `{ tenantId }` — sign in to another account: the stand-in for your sign-in. */
    switchAccount: async (request: Request) => {
      const { tenantId } = (await request.json()) as { tenantId?: string };
      if (!tenantId || !ACCOUNTS[tenantId]) return json({ error: 'No such account' }, 400);
      return Response.json({ ok: true }, { headers: { 'set-cookie': `kw_account=${encodeURIComponent(tenantId)}; Path=/; HttpOnly; SameSite=Lax` } });
    },

    /**
     * POST /api/hooks/:tenantId/:workflowId — the webhook trigger. No
     * session here: the signature proves the sender. The body is passed on
     * exactly as received, since the signature is over those bytes.
     */
    webhook: async (request: Request, { tenantId, workflowId }: { tenantId: string; workflowId: string }) => {
      const url = new URL(request.url);
      const res = await app.webhook({
        tenantId,
        workflowId,
        method: request.method,
        headers: request.headers,
        query: Object.fromEntries(url.searchParams),
        body: await request.text(),
      });
      return json(res.body, res.status);
    },
  };
}

export type Routes = ReturnType<typeof createRoutes>;
