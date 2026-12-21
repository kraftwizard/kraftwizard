/**
 * Orbit's web process: a page of deals, tickets, activity and runs, the
 * routes that move deals, and the support form's webhook. Plain `node:http`,
 * so the example installs nothing; the webhook goes through `expressWebhook`
 * all the same, since it takes requests by their shape.
 *
 * With Express itself, the webhook route is one line:
 *
 *   app.post('/hooks/:tenant/:workflow', express.raw({ type: '*\/*' }), expressWebhook(orbit.webhook, (req) => ({ tenantId: req.params.tenant, workflowId: req.params.workflow })));
 *
 * Every other route takes the account from the session and checks the
 * person's role here; the webhook has no session, and its signature proves
 * the sender.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { expressWebhook, type ExpressLikeRequest, type ExpressLikeResponse } from '@kraftwizard/workflow-core/webhooks';
import type { RunRecord } from '@kraftwizard/workflow-core';
import { STAGES, type Activity, type Deal, type Ticket } from './db';
import { NotFoundError, PLANS, type Orbit } from './orbit';

export interface User {
  id: string;
  name: string;
  tenantId: string;
  role: 'admin' | 'viewer';
}

/** Orbit's people. In Orbit, these come from its sign-in. */
export const USERS: User[] = [
  { id: 'dana@acme.example', name: 'Dana (Acme, admin)', tenantId: 'acme', role: 'admin' },
  { id: 'sam@acme.example', name: 'Sam (Acme, viewer)', tenantId: 'acme', role: 'viewer' },
  { id: 'peter@initech.example', name: 'Peter (Initech, admin)', tenantId: 'initech', role: 'admin' },
];

/** What each role may do; checked by every route below. */
export const ROLES = {
  admin: { moveDeals: true, viewRuns: true },
  viewer: { moveDeals: false, viewRuns: false },
} as const;

type Permission = keyof (typeof ROLES)['admin'];
const MAX_BODY = 1_000_000;

/** The signed-in person: a cookie standing in for Orbit's session. Never the URL or the body. */
export function userOf(req: IncomingMessage): User {
  const id = /(?:^|;\s*)orbit_user=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
  return USERS.find((u) => u.id === decodeURIComponent(id ?? '')) ?? USERS[0];
}

/** The whole body, as received: the webhook's signature is over these bytes. */
async function rawBody(req: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** A form post's or a JSON body's fields. */
function fields(req: IncomingMessage, body: Buffer): Record<string, string> {
  const text = body.toString('utf8');
  if (req.headers['content-type']?.startsWith('application/json')) return text ? (JSON.parse(text) as Record<string, string>) : {};
  return Object.fromEntries(new URLSearchParams(text));
}

/** The parts of a Node response `expressWebhook` writes to, as Express has them. */
function expressResponse(res: ServerResponse): ExpressLikeResponse {
  const self: ExpressLikeResponse = {
    status: (code) => ((res.statusCode = code), self),
    setHeader: (name, value) => (res.setHeader(name, value), self),
    json: (body) => (res.setHeader('content-type', 'application/json'), res.end(JSON.stringify(body)), self),
  };
  return self;
}

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};
const back = (res: ServerResponse, notice: string) => {
  res.writeHead(303, { location: `/?notice=${encodeURIComponent(notice)}` });
  res.end();
};

export function createHandler(orbit: Orbit) {
  const webhook = expressWebhook(orbit.webhook, (req: ExpressLikeRequest & { params: { tenant: string; workflow: string } }) => ({ tenantId: req.params.tenant, workflowId: req.params.workflow }));

  /** The person, or a 403 sent when their role lacks the permission. */
  const allow = (req: IncomingMessage, res: ServerResponse, permission?: Permission): User | null => {
    const user = userOf(req);
    if (!permission || ROLES[user.role][permission]) return user;
    json(res, 403, { error: `${user.name} can’t ${permission}` });
    return null;
  };

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://orbit.local');
    const body = req.method === 'POST' ? await rawBody(req) : Buffer.alloc(0);
    if (!body) return json(res, 413, { error: 'The body is too large' });
    try {
      const hook = /^\/hooks\/([\w-]+)\/([\w-]+)$/.exec(url.pathname);
      if (hook) {
        // What express.raw() would have done: the body as a Buffer, untouched.
        const request = { method: req.method, headers: req.headers, query: Object.fromEntries(url.searchParams), body, params: { tenant: hook[1], workflow: hook[2] } };
        return await webhook(request, expressResponse(res));
      }

      const move = /^\/deals\/([\w-]+)\/stage$/.exec(url.pathname);
      if (move && req.method === 'POST') {
        const user = allow(req, res, 'moveDeals');
        if (!user) return;
        const { stage } = fields(req, body);
        const { started, refused } = await orbit.moveDeal(user.tenantId, move[1], String(stage));
        if (req.headers.accept?.includes('application/json')) return json(res, 200, { started: started.map((r) => r.id), refused });
        return back(res, refused ? `Moved; ${refused}` : `Moved to ${stage}; ${started.length} automation run(s) started`);
      }

      if (url.pathname === '/session' && req.method === 'POST') {
        const id = fields(req, body).user;
        if (!USERS.some((u) => u.id === id)) return json(res, 400, { error: 'No such person' });
        res.writeHead(303, { location: '/', 'set-cookie': `orbit_user=${encodeURIComponent(id)}; Path=/; HttpOnly; SameSite=Lax` });
        return void res.end();
      }

      if (url.pathname === '/api/runs' && req.method === 'GET') {
        const user = allow(req, res, 'viewRuns');
        if (!user) return;
        return json(res, 200, { runs: await orbit.runs(user.tenantId) });
      }

      if (url.pathname === '/' && req.method === 'GET') {
        const user = userOf(req);
        const [deals, tickets, activity, used] = await Promise.all([
          orbit.data.deals(user.tenantId),
          orbit.data.tickets(user.tenantId),
          orbit.data.activity(user.tenantId),
          orbit.data.runsThisMonth(user.tenantId),
        ]);
        const runs = ROLES[user.role].viewRuns ? await orbit.runs(user.tenantId) : null;
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'" });
        return void res.end(page({ user, deals, tickets, activity, runs, used, notice: url.searchParams.get('notice') }));
      }

      json(res, 404, { error: 'Not found' });
    } catch (err) {
      if (err instanceof NotFoundError) return json(res, 404, { error: err.message });
      throw err;
    }
  };
}

/* ---------------------------------- the page ---------------------------------- */

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Everything shown came from someone: escape it. */
const h = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
const when = (iso: string) => h(iso.slice(0, 16).replace('T', ' '));

function page(p: { user: User; deals: Deal[]; tickets: Ticket[]; activity: Activity[]; runs: RunRecord[] | null; used: number; notice: string | null }): string {
  const plan = PLANS[p.user.tenantId];
  const canMove = ROLES[p.user.role].moveDeals;
  const deal = (d: Deal) =>
    `<tr><td>${h(d.title)}</td><td>${h(d.owner)}</td><td>€${h(d.amount)}</td><td>${when(d.updatedAt)}</td><td>${
      canMove
        ? `<form method="post" action="/deals/${h(d.id)}/stage"><select name="stage" aria-label="Stage of ${h(d.title)}">${STAGES.map((s) => `<option${s === d.stage ? ' selected' : ''}>${h(s)}</option>`).join('')}</select> <button>Move</button></form>`
        : h(d.stage)
    }</td></tr>`;
  const runs = p.runs
    ? `<h2>Automation runs</h2><table><tr><th>Run</th><th>Workflow</th><th>Started by</th><th>Status</th><th>Meter</th></tr>${p.runs
        .map((r) => `<tr><td><code>${h(r.id)}</code></td><td>${h(r.workflowId)}</td><td>${h(r.trigger.type)}</td><td>${h(r.status)}</td><td><code>${h(r.hostRef)}</code></td></tr>`)
        .join('')}</table>`
    : '<p class="muted">Your role can’t see automation runs.</p>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Orbit CRM</title><style>${CSS}</style></head><body>
<header><h1>Orbit CRM</h1><span class="muted">${h(plan?.name)} · ${h(p.used)} of ${h(plan?.runsPerMonth)} runs this month</span>
<form method="post" action="/session"><label>Signed in as <select name="user">${USERS.map((u) => `<option value="${h(u.id)}"${u.id === p.user.id ? ' selected' : ''}>${h(u.name)}</option>`).join('')}</select></label> <button>Switch</button></form></header>
<main>${p.notice ? `<p class="notice" role="status">${h(p.notice)}</p>` : ''}
<p class="muted">Move a deal to Won: Orbit emits <code>deal.stageChanged</code> and the worker books a kick-off ticket. <a href="/">Refresh</a> to see what the worker did.</p>
<h2>Deals</h2><table><tr><th>Deal</th><th>Owner</th><th>Amount</th><th>Last moved</th><th>Stage</th></tr>${p.deals.map(deal).join('')}</table>
<h2>Tickets</h2>${p.tickets.length ? `<ul>${p.tickets.map((t) => `<li><b>${h(t.id)}</b> ${h(t.queue)} · ${h(t.subject)}</li>`).join('')}</ul>` : '<p class="muted">None yet.</p>'}
<h2>Activity</h2>${p.activity.length ? `<ul>${p.activity.map((a) => `<li><b>${h(a.channel)}</b> ${h(a.message)}</li>`).join('')}</ul>` : '<p class="muted">Nothing yet.</p>'}
${runs}</main></body></html>`;
}

const CSS = `*{box-sizing:border-box}body{margin:0;font:14px system-ui,sans-serif;background:#f6f6f4;color:#17151f}
header{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:10px 16px;background:#fff;border-bottom:1px solid #e3e1db}header h1{font-size:16px;margin:0}header form{margin-left:auto}
main{padding:12px 16px;max-width:960px}table{border-collapse:collapse;width:100%;background:#fff}td,th{padding:6px 8px;border-bottom:1px solid #eceae4;text-align:left}
.muted{color:#6b6779}.notice{background:#e8f3ec;padding:8px 12px;border-radius:6px}code{font-size:12px}
@media (prefers-color-scheme:dark){body{background:#0d0c11;color:#f3f2f7}header,table{background:#15141b;border-color:#282632}td,th{border-color:#282632}.notice{background:#1d2a22}}`;
