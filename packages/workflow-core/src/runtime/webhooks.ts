/**
 * Webhook triggers. The host routes a request to
 * `handle()`; it is verified on the raw body, de-duplicated by delivery ID,
 * durably queued, and answered at once — no step runs inside the request.
 *
 * Signatures follow the Standard Webhooks scheme: `webhook-id`,
 * `webhook-timestamp` and `webhook-signature: v1,<base64 HMAC-SHA256 of
 * "id.timestamp.body">`. Two secrets can be active while one is rotated.
 *
 * The tenant's inbound limit counts only deliveries that pass
 * verification, as `webhook`. A request that fails before then is counted
 * apart, as `webhook.unverified`, and answered 429 past that limit: a
 * flood of bad signatures is throttled without blocking good deliveries.
 */
import { InputError, InvalidDefinitionError, LimitError, QuotaError } from './errors';
import { DEFAULT_LIMITS } from './limits';
import { systemClock, type Clock } from './memory';
import type { InboundKind } from './inbound';
import { FINAL_STATUSES, type CredentialsAdapter, type RunRecord, type StorageAdapter } from './types';
import type { createRuntime } from './engine';

/**
 * An incoming webhook delivery, as the host passes it to `handle()`: the
 * tenant and workflow it is for, and the raw request.
 */
export interface WebhookRequest {
  tenantId: string;
  workflowId: string;
  method: string;
  headers: Record<string, string | undefined> | Headers;
  query?: Record<string, string>;
  /** The raw body, exactly as received: signatures are over these bytes. */
  body: string;
}

/**
 * What to answer a webhook delivery with: an HTTP status, and the run ID, a
 * duplicate flag or an error — or, for a trigger set to answer with a step's
 * output, that output.
 */
export interface WebhookResponse {
  status: number;
  body: { runId?: string; duplicate?: boolean; error?: string; retryAfterSeconds?: number; [key: string]: unknown };
  /** e.g. `Retry-After` on a 429. */
  headers?: Record<string, string>;
}

/**
 * Headers that carry a credential, kept out of the run's input so they are
 * never stored: cookies, authorization, API keys, and the signature
 * and token headers once verified — this one's and other senders'.
 */
const CREDENTIAL_HEADERS = new Set(['authorization', 'proxy-authorization', 'cookie', 'set-cookie', 'webhook-signature', 'x-webhook-token', 'x-api-key', 'api-key', 'apikey', 'x-hub-signature', 'x-hub-signature-256', 'stripe-signature', 'x-slack-signature', 'x-twilio-signature', 'x-shopify-hmac-sha256', 'x-gitlab-token']);
/** And any header named for a token, secret, signature, password, API key or session. */
const CREDENTIAL_NAME = /(?:^|[-_])(?:token|secret|signature|sig|password|passwd|api-?key|hmac|session|auth|credentials?)(?:$|[-_])/;

/** Whether a request header carries a credential, so it stays out of the run's input. */
const isCredentialHeader = (name: string): boolean => CREDENTIAL_HEADERS.has(name.toLowerCase()) || CREDENTIAL_NAME.test(name.toLowerCase());

const b64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Constant-time comparison of two strings. */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** The signature for a delivery, as `v1,<base64>`. A `whsec_` secret is base64; any other is used as text. */
export async function signWebhook(secret: string, id: string, timestamp: number | string, body: string): Promise<string> {
  const keyBytes = secret.startsWith('whsec_') ? fromB64(secret.slice(6)) : new TextEncoder().encode(secret);
  const key = await globalThis.crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await globalThis.crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${body}`));
  return `v1,${b64(mac)}`;
}

/** Whether a request is signed by one of `secrets`, within the tolerance. */
export async function verifyWebhook(
  secrets: string[],
  h: { id?: string; timestamp?: string; signature?: string },
  body: string,
  o: { now?: number; toleranceSeconds?: number } = {}
): Promise<boolean> {
  if (!h.id || !h.timestamp || !h.signature || !secrets.length) return false;
  const ts = Number(h.timestamp);
  const now = (o.now ?? Date.now()) / 1000;
  if (!Number.isFinite(ts) || Math.abs(now - ts) > (o.toleranceSeconds ?? DEFAULT_LIMITS.webhookToleranceSeconds)) return false;
  const given = h.signature.split(' ').filter((s) => s.startsWith('v1,'));
  for (const secret of secrets) {
    const expected = await signWebhook(secret, h.id, h.timestamp, body);
    if (given.some((g) => safeEqual(g, expected))) return true;
  }
  return false;
}

/**
 * Options for {@link createWebhookHandler}: the runtime and storage to start
 * runs with, and where the signing secrets come from.
 */
export interface WebhookHandlerOptions {
  runtime: Pick<ReturnType<typeof createRuntime>, 'startDetailed'> & Partial<Pick<ReturnType<typeof createRuntime>, 'inbound'>>;
  storage: StorageAdapter;
  credentials?: CredentialsAdapter;
  clock?: Clock;
  /** Seconds a delivery's timestamp may differ from now; per tenant with a function. Defaults to 300. */
  toleranceSeconds?: number | ((tenantId: string) => number);
  payloadBytes?: number;
  /** How often a request answering with a step's output checks on the run, in ms. Defaults to 100. */
  pollMs?: number;
}

/**
 * Secrets are read from the credentials adapter as `webhook:<workflowId>`
 * and, during rotation, `webhook:<workflowId>:previous`.
 */
export function createWebhookHandler(o: WebhookHandlerOptions) {
  const clock = o.clock ?? systemClock;
  /** The tenant's inbound limit for `kind`: a 429 with `Retry-After` past it. */
  async function limited(req: WebhookRequest, kind: InboundKind): Promise<WebhookResponse | undefined> {
    try {
      await o.runtime.inbound?.({ tenantId: req.tenantId, kind, workflowId: req.workflowId });
    } catch (e) {
      const after = (e as { retryAfterSeconds?: number }).retryAfterSeconds;
      if (after === undefined) throw e;
      return { status: 429, body: { error: 'Too many requests', retryAfterSeconds: after }, headers: { 'Retry-After': String(after) } };
    }
  }

  return async function handle(req: WebhookRequest): Promise<WebhookResponse> {
    // A request refused before it is verified counts only against the failures' own limit (G-18).
    const refuse = async (r: WebhookResponse) => (await limited(req, 'webhook.unverified')) ?? r;
    const header = (name: string) => (req.headers instanceof Headers ? req.headers.get(name) ?? undefined : Object.entries(req.headers).find(([k]) => k.toLowerCase() === name)?.[1]);
    const activation = await o.storage.getActivation(req.tenantId, req.workflowId);
    const def = activation && (await o.storage.getDefinition(req.tenantId, activation.definitionHash));
    const trigger = def?.nodes.find((n) => n.type === 'trigger.webhook');
    if (!def || !trigger) return refuse({ status: 404, body: { error: 'No active workflow listens here' } });
    const method = String(trigger.settings.method ?? 'POST').toUpperCase();
    if (req.method.toUpperCase() !== method) return refuse({ status: 405, body: { error: `Use ${method}` } });
    if (new TextEncoder().encode(req.body).length > (o.payloadBytes ?? DEFAULT_LIMITS.payloadBytes)) return refuse({ status: 413, body: { error: 'The payload is too large' } });

    const auth = String(trigger.settings.auth ?? 'hmac');
    const secrets = (await Promise.all([`webhook:${req.workflowId}`, `webhook:${req.workflowId}:previous`].map((n) => o.credentials?.secret(req.tenantId, n)))).filter((s): s is string => !!s);
    if (auth === 'hmac') {
      const ok = await verifyWebhook(secrets, { id: header('webhook-id'), timestamp: header('webhook-timestamp'), signature: header('webhook-signature') }, req.body, {
        now: clock.now(),
        toleranceSeconds: typeof o.toleranceSeconds === 'function' ? o.toleranceSeconds(req.tenantId) : o.toleranceSeconds,
      });
      if (!ok) return refuse({ status: 401, body: { error: 'Bad or missing signature' } });
    } else if (auth === 'token') {
      const given = header('x-webhook-token') ?? header('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
      if (!secrets.some((s) => safeEqual(given, s))) return refuse({ status: 401, body: { error: 'Bad or missing token' } });
    }
    // Verified: now the tenant's own limit, before anything is queued (TRU-11).
    const over = await limited(req, 'webhook');
    if (over) return over;

    const type = header('content-type') ?? '';
    let body: unknown = req.body;
    if (type.includes('json')) {
      try {
        body = req.body ? JSON.parse(req.body) : {};
      } catch {
        return { status: 400, body: { error: 'The body isn’t valid JSON' } };
      }
    } else if (type.includes('x-www-form-urlencoded')) body = Object.fromEntries(new URLSearchParams(req.body));
    const deliveryId = header('webhook-id') ?? header('x-request-id');
    const headers: Record<string, string> = {};
    const entries = req.headers instanceof Headers ? [...req.headers.entries()] : Object.entries(req.headers);
    // Credentials are never stored with the run (G-35).
    for (const [k, v] of entries) if (v !== undefined && !isCredentialHeader(k)) headers[k.toLowerCase()] = String(v);
    try {
      const { run, created } = await o.runtime.startDetailed(def, { method, deliveryId, headers, query: req.query ?? {}, body }, { tenantId: req.tenantId, source: 'webhook', ...(deliveryId ? { idempotencyKey: `webhook:${deliveryId}` } : {}) });
      // Answer with a step's output once it has run (RUN-24); the run itself goes on in the workers.
      if (trigger.settings.respond === 'step' && typeof trigger.settings.respondStep === 'string') {
        const seconds = Math.min(Math.max(1, Number(trigger.settings.respondTimeout) || 10), 30);
        return reply(req.tenantId, run.id, trigger.settings.respondStep, seconds * 1000);
      }
      // A repeated delivery starts nothing new (RUN-22).
      return { status: created ? 202 : 200, body: { runId: run.id, ...(created ? {} : { duplicate: true }) } };
    } catch (err) {
      if (err instanceof QuotaError) return { status: 429, body: { error: err.message } };
      if (err instanceof LimitError) return { status: 413, body: { error: err.message } };
      if (err instanceof InvalidDefinitionError || err instanceof InputError) return { status: 422, body: { error: err.message } };
      throw err;
    }
  };

  /**
   * Waits up to `ms` for `stepId` to run, then answers with its output (200);
   * with 500 if the step or the run failed first; with the run's status (200)
   * if the run ended without it; and with 202 and the run ID if time ran out.
   */
  async function reply(tenantId: string, runId: string, stepId: string, ms: number): Promise<WebhookResponse> {
    const end = Date.now() + ms;
    const headers = { 'x-kw-run-id': runId };
    for (;;) {
      const run: RunRecord | undefined = (await o.storage.getRun(tenantId, runId))?.run;
      const rec = run?.steps[stepId];
      if (run && rec?.status === 'succeeded') {
        const output = rec.outputRef ? JSON.parse((await o.storage.getBlob(tenantId, rec.outputRef)) ?? 'null') : rec.output;
        return { status: 200, body: output && typeof output === 'object' && !Array.isArray(output) ? (output as Record<string, unknown>) : { value: output ?? null }, headers };
      }
      if (run && (rec?.status === 'failed' || ['failed', 'timed_out', 'cancelled'].includes(run.status))) {
        return { status: 500, body: { runId, error: 'The run failed before it could answer', code: rec?.attempts.at(-1)?.error?.code ?? run.error?.code ?? 'run.failed' }, headers };
      }
      if (run && (rec?.status === 'skipped' || FINAL_STATUSES.includes(run.status))) return { status: 200, body: { runId, status: rec?.status ?? run.status }, headers };
      if (Date.now() >= end) return { status: 202, body: { runId, timedOut: true }, headers };
      await new Promise((r) => setTimeout(r, Math.max(1, Math.min(o.pollMs ?? 100, end - Date.now()))));
    }
  }
}
