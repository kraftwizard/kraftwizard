/**
 * The HTTP layer: one function per route, from a web `Request` to a
 * `Response`, and `handle()` to route them. Vite's dev server mounts
 * `handle` under /api (see vite.config.ts); in your app, any server that
 * speaks Fetch does.
 *
 * Every route but the link's takes the person from the session and checks
 * what they may do here. The link's routes have no session: the token is
 * the approver's proof, and the decision is recorded as theirs.
 */
import { DecisionValuesError, InputError, RunStateError, TokenError } from '@kraftwizard/workflow-core';
import { currentPerson, PEOPLE, type Person } from './people';
import { NotFoundError, type Inbox } from './backend';

const json = (body: unknown, status = 200, headers?: Record<string, string>) => Response.json(body, { status, headers });
const DECISIONS = ['approved', 'rejected'] as const;
type Decision = (typeof DECISIONS)[number];

/** Turns the backend's errors into status codes. */
async function respond(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof NotFoundError) return json({ error: err.message }, 404);
    if (err instanceof DecisionValuesError) return json({ error: err.message, issues: err.issues }, 422);
    if (err instanceof InputError) return json({ error: err.message }, 422);
    // A used or expired link: gone for good.
    if (err instanceof TokenError) return json({ error: err.message, code: err.code }, 410);
    if (err instanceof RunStateError) return json({ error: err.message }, 409);
    throw err;
  }
}

async function body<T>(request: Request): Promise<T> {
  return ((await request.json().catch(() => ({}))) ?? {}) as T;
}

const decisionOf = (v: unknown): Decision | null => (DECISIONS.includes(v as Decision) ? (v as Decision) : null);

export function createRoutes(inbox: Inbox, personOf: (request: Request) => Person = currentPerson) {
  const routes = {
    /** GET /api/me — who is signed in, and who else one can sign in as. */
    me: (request: Request) => respond(async () => json({ person: personOf(request), people: PEOPLE })),

    /** POST /api/session `{ person }` — sign in as someone else (the stand-in for your sign-in). */
    session: (request: Request) =>
      respond(async () => {
        const { person } = await body<{ person?: string }>(request);
        if (!PEOPLE.some((p) => p.id === person)) return json({ error: 'No such person' }, 400);
        return json({ ok: true }, 200, { 'set-cookie': `inbox_user=${encodeURIComponent(String(person))}; Path=/; HttpOnly; SameSite=Lax` });
      }),

    /** POST /api/claims — the claim form's answers. The requester is whoever is signed in. */
    submit: (request: Request) =>
      respond(async () => {
        const person = personOf(request);
        if (!person.submit) return json({ error: `${person.name} can’t submit claims` }, 403);
        const answers = await body<{ amount?: unknown; description?: unknown }>(request);
        if (!(Number(answers.amount) > 0) || !String(answers.description ?? '').trim()) return json({ error: 'A claim needs an amount and what it’s for' }, 422);
        return json(await inbox.submit(person.tenantId, person.id, { amount: answers.amount, description: answers.description }), 201);
      }),

    /** GET /api/claims — the person's claims, or all of them for someone who decides for others. */
    claims: (request: Request) =>
      respond(async () => {
        const person = personOf(request);
        return json(await inbox.claims(person.tenantId, person.id, person.decideForOthers));
      }),

    /** GET /api/inbox — what waits on the person. */
    pending: (request: Request) =>
      respond(async () => {
        const person = personOf(request);
        return json(inbox.pending(person.tenantId, person.id, person.decideForOthers));
      }),

    /**
     * POST /api/inbox/:waitId `{ decision, comment, values }` — an approver
     * decides; someone who may decide for others does so as an override.
     * Anyone else is refused here, before the runtime refuses them too.
     */
    decide: (request: Request, { waitId }: { waitId: string }) =>
      respond(async () => {
        const person = personOf(request);
        const item = inbox.item(person.tenantId, waitId);
        const approver = item.approvers.includes(person.id);
        if (!approver && !person.decideForOthers) return json({ error: `${person.name} isn’t an approver of this request` }, 403);
        const b = await body<{ decision?: unknown; comment?: string; values?: Record<string, unknown> }>(request);
        const decision = decisionOf(b.decision);
        if (!decision) return json({ error: 'Decide approved or rejected' }, 400);
        const run = await inbox.decide(person.tenantId, waitId, { by: person.id, override: !approver, decision, comment: b.comment, values: b.values });
        return json({ runId: run.id, status: run.status, override: !approver });
      }),

    /** GET /api/mail — the emails sent to the person: their mail client, in this example. */
    mail: (request: Request) => respond(async () => json(inbox.mailbox(personOf(request).id))),

    /** GET /api/notifications — what the workflow told the person. */
    notifications: (request: Request) =>
      respond(async () => {
        const person = personOf(request);
        return json(inbox.notificationsFor(person.tenantId, person.id));
      }),

    /** POST /api/links/lookup `{ token }` — the request a link is for, for its confirmation page. Decides nothing. */
    lookupLink: (request: Request) =>
      respond(async () => {
        const { token } = await body<{ token?: string }>(request);
        const item = inbox.lookupLink(String(token ?? ''));
        return json({ approver: item.approver, message: item.message, deadline: item.deadline, form: item.form, status: item.status, decidedBy: item.decidedBy ?? null });
      }),

    /** POST /api/links/decide `{ token, decision, comment, values }` — the confirmation page's button. */
    decideByLink: (request: Request) =>
      respond(async () => {
        const b = await body<{ token?: string; decision?: unknown; comment?: string; values?: Record<string, unknown> }>(request);
        const decision = decisionOf(b.decision);
        if (!b.token || !decision) return json({ error: 'A link decision needs its token and approved or rejected' }, 400);
        const run = await inbox.decideByLink(b.token, { decision, comment: b.comment, values: b.values });
        return json({ runId: run.id, status: run.status });
      }),
  };

  /** Routes a request under /api to its function; null when none matches. */
  async function handle(request: Request): Promise<Response | null> {
    const { pathname } = new URL(request.url);
    const m = request.method;
    if (pathname === '/api/me' && m === 'GET') return routes.me(request);
    if (pathname === '/api/session' && m === 'POST') return routes.session(request);
    if (pathname === '/api/claims') return m === 'POST' ? routes.submit(request) : routes.claims(request);
    if (pathname === '/api/inbox' && m === 'GET') return routes.pending(request);
    const decide = /^\/api\/inbox\/([\w-]+)$/.exec(pathname);
    if (decide && m === 'POST') return routes.decide(request, { waitId: decide[1] });
    if (pathname === '/api/mail' && m === 'GET') return routes.mail(request);
    if (pathname === '/api/notifications' && m === 'GET') return routes.notifications(request);
    if (pathname === '/api/links/lookup' && m === 'POST') return routes.lookupLink(request);
    if (pathname === '/api/links/decide' && m === 'POST') return routes.decideByLink(request);
    return null;
  }

  return { ...routes, handle };
}

export type Routes = ReturnType<typeof createRoutes>;
