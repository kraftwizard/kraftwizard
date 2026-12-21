/**
 * @kraftwizard/workflow-core/webhooks — small adapters from Fetch, Express and
 * Fastify to the request and answer of `createWebhookHandler`.
 * Server-only, and with no dependency on any framework: each takes the
 * framework's request and reply by their shape alone.
 *
 *   const handle = createWebhookHandler({ runtime, storage, credentials });
 *   app.post('/hooks/:tenant/:workflow', express.raw({ type: '*\/*' }), expressWebhook(handle, (req) => ({ tenantId: req.params.tenant, workflowId: req.params.workflow })));
 *
 * Signatures are over the raw body, so each framework must hand the body
 * over unparsed: `express.raw()`, or a Fastify content-type parser with
 * `parseAs: 'string'` (or `request.rawBody`). A body some parser already
 * turned into an object is refused with 400, never re-serialised.
 *
 * @module
 */
import type { WebhookRequest, WebhookResponse } from '../runtime/webhooks';

/** The tenant and workflow a delivery is for, as the host's route says. */
export interface WebhookRoute {
  tenantId: string;
  workflowId: string;
}

/** What `createWebhookHandler` returns. */
export type WebhookHandle = (req: WebhookRequest) => Promise<WebhookResponse>;

/** Finds the route of a request; null answers 404. */
type Router<R> = (req: R) => WebhookRoute | null | undefined | Promise<WebhookRoute | null | undefined>;

/** Header values as Node frameworks give them: a list for repeated headers. */
type NodeHeaders = Record<string, string | string[] | number | undefined>;

const NOT_RAW: WebhookResponse = { status: 400, body: { error: 'The body was parsed before the webhook could verify it; give the handler the raw body' } };
const NO_ROUTE: WebhookResponse = { status: 404, body: { error: 'No active workflow listens here' } };

/** One value per header, repeated ones joined with `, `. */
function headersOf(h: NodeHeaders): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) if (v !== undefined) out[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
  return out;
}

/** The first value of each query parameter. */
function queryOf(q: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (q && typeof q === 'object') for (const [k, v] of Object.entries(q)) if (v !== undefined && typeof (Array.isArray(v) ? v[0] : v) !== 'object') out[k] = String(Array.isArray(v) ? v[0] : v);
  return out;
}

/** The raw body as text, or null when a parser already turned it into something else. */
function rawText(body: unknown): string | null {
  if (body == null) return '';
  if (typeof body === 'string') return body;
  if (body instanceof Uint8Array) return new TextDecoder().decode(body);
  if (body instanceof ArrayBuffer) return new TextDecoder().decode(new Uint8Array(body));
  return null;
}

/* ---------------------------------- Fetch ---------------------------------- */

/** A Fetch `Request` (Next.js route handlers, Hono, Bun, Deno, Workers) as the handler's request. */
export async function fromFetchRequest(request: Request, route: WebhookRoute): Promise<WebhookRequest> {
  const url = new URL(request.url);
  return { ...route, method: request.method, headers: request.headers, query: Object.fromEntries(url.searchParams), body: await request.text() };
}

/** The handler's answer as a Fetch `Response`, as JSON. */
export function toFetchResponse(res: WebhookResponse): Response {
  return new Response(JSON.stringify(res.body), { status: res.status, headers: { 'content-type': 'application/json', ...res.headers } });
}

/** A Fetch handler: `(request) => Response`, for the route `route` finds. */
export function fetchWebhook(handle: WebhookHandle, route: Router<Request>): (request: Request) => Promise<Response> {
  return async (request) => {
    const r = await route(request);
    return toFetchResponse(r ? await handle(await fromFetchRequest(request, r)) : NO_ROUTE);
  };
}

/* --------------------------------- Express --------------------------------- */

/** The parts of an Express (or Node `http`) request the adapter reads. */
export interface ExpressLikeRequest {
  method?: string;
  headers: NodeHeaders;
  query?: unknown;
  /** The raw body: a Buffer from `express.raw()`, or a string from `express.text()`. */
  body?: unknown;
  /** Set by raw-body middleware that keeps the parsed body as well. */
  rawBody?: unknown;
}

/** The parts of an Express response the adapter writes. */
export interface ExpressLikeResponse {
  status(code: number): unknown;
  setHeader(name: string, value: string): unknown;
  json(body: unknown): unknown;
}

/** An Express request as the handler's request; null when its body isn't raw. */
export function fromExpressRequest(req: ExpressLikeRequest, route: WebhookRoute): WebhookRequest | null {
  const body = rawText(req.rawBody ?? req.body);
  return body === null ? null : { ...route, method: req.method ?? 'POST', headers: headersOf(req.headers), query: queryOf(req.query), body };
}

/** Writes the handler's answer to an Express response. */
export function sendExpress(res: ExpressLikeResponse, answer: WebhookResponse): void {
  for (const [k, v] of Object.entries(answer.headers ?? {})) res.setHeader(k, v);
  res.status(answer.status);
  res.json(answer.body);
}

/** Express middleware for the route `route` finds. Mount it after `express.raw({ type: '*\/*' })`. */
export function expressWebhook<R extends ExpressLikeRequest>(handle: WebhookHandle, route: Router<R>): (req: R, res: ExpressLikeResponse, next?: (err?: unknown) => void) => Promise<void> {
  return async (req, res, next) => {
    try {
      const r = await route(req);
      const request = r && fromExpressRequest(req, r);
      sendExpress(res, !r ? NO_ROUTE : request ? await handle(request) : NOT_RAW);
    } catch (err) {
      if (next) next(err);
      else throw err;
    }
  };
}

/* --------------------------------- Fastify --------------------------------- */

/** The parts of a Fastify request the adapter reads. */
export interface FastifyLikeRequest {
  method: string;
  headers: NodeHeaders;
  query?: unknown;
  /** A string, with a content-type parser that has `parseAs: 'string'`. */
  body?: unknown;
  /** Set by `fastify-raw-body`. */
  rawBody?: unknown;
}

/** The parts of a Fastify reply the adapter writes. */
export interface FastifyLikeReply {
  code(statusCode: number): unknown;
  header(name: string, value: string): unknown;
  send(payload: unknown): unknown;
}

/** A Fastify request as the handler's request; null when its body isn't raw. */
export function fromFastifyRequest(req: FastifyLikeRequest, route: WebhookRoute): WebhookRequest | null {
  const body = rawText(req.rawBody ?? req.body);
  return body === null ? null : { ...route, method: req.method, headers: headersOf(req.headers), query: queryOf(req.query), body };
}

/** Writes the handler's answer to a Fastify reply. */
export function sendFastify(reply: FastifyLikeReply, answer: WebhookResponse): unknown {
  for (const [k, v] of Object.entries(answer.headers ?? {})) reply.header(k, v);
  reply.code(answer.status);
  return reply.send(answer.body);
}

/** A Fastify route handler for the route `route` finds. */
export function fastifyWebhook<R extends FastifyLikeRequest>(handle: WebhookHandle, route: Router<R>): (req: R, reply: FastifyLikeReply) => Promise<unknown> {
  return async (req, reply) => {
    const r = await route(req);
    const request = r && fromFastifyRequest(req, r);
    return sendFastify(reply, !r ? NO_ROUTE : request ? await handle(request) : NOT_RAW);
  };
}
