/**
 * Log streaming: the runtime's events, in batches, to a log service
 * — Datadog, Splunk, or any HTTP intake — through a sink. Every connector
 * sends the same events: secrets already redacted by the runtime, and
 * approval tokens and links, which only live subscribers get, removed. No
 * vendor SDK: the connectors post each service's documented JSON with the
 * `fetch` they are given, or by default through the outbound guard, pinned to
 * the address it checked — pass `allowHost` for an intake on your own
 * network.
 */
import type { EventListener } from '../runtime/engine';
import type { Logger, RunEvent, RunEventType } from '../runtime/types';
import type { GuardOptions } from '../steps-external/guard';
import { guardedFetch } from '../steps-external/http';

/** Where a batch of events goes. Throw to have the batch retried. */
export interface LogSink {
  send(batch: RunEvent[]): Promise<void>;
}

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number }>;

/** The default: guarded and pinned, the answer's body discarded. */
const guarded =
  ({ resolveHost, allowHost, blockHost }: GuardOptions): Fetch =>
  async (url, init) => {
    const res = await guardedFetch(new URL(url), init, { resolveHost, allowHost, blockHost });
    await res.body?.cancel();
    return res;
  };

/** Keys only live subscribers may see: approval tokens and links. */
const LIVE_ONLY = ['token', 'tokens', 'links', 'approverLinks'];

/** An event as it may leave the host: without approval tokens and links. */
export function forLogs(e: RunEvent): RunEvent {
  if (!e.data || !LIVE_ONLY.some((k) => k in e.data!)) return e;
  const data = { ...e.data };
  for (const k of LIVE_ONLY) delete data[k];
  return { ...e, data };
}

/**
 * Streams the runtime's events to a sink in batches of `batchSize` (50) or
 * every `flushMs` (2 s). A batch that fails is retried with backoff; past
 * `maxBuffered` (10,000) events the oldest are dropped and counted.
 *
 * Without `tenants` every tenant's events go to the sink. To send a tenant
 * its own logs — to its own Datadog, say — pass `tenants`: a list of tenant
 * IDs, or a function that picks them.
 */
export function streamEvents(
  runtime: { on(type: RunEventType | '*', fn: EventListener): () => void },
  sink: LogSink,
  o: { batchSize?: number; flushMs?: number; maxBuffered?: number; types?: RunEventType[]; tenants?: readonly string[] | ((tenantId: string) => boolean); logger?: Logger } = {}
): { flush(): Promise<void>; stop(): Promise<void>; readonly dropped: number } {
  const size = o.batchSize ?? 50;
  const max = o.maxBuffered ?? 10_000;
  let buffer: RunEvent[] = [];
  let dropped = 0;
  let sending: Promise<void> | null = null;
  let failures = 0;
  let retryAt = 0;
  const every = o.flushMs ?? 2000;
  const listed = Array.isArray(o.tenants) ? new Set(o.tenants) : null;
  const tenant = (id: string) => (typeof o.tenants === 'function' ? o.tenants(id) === true : listed ? listed.has(id) : true);
  const flush = async (): Promise<void> => {
    if (sending) return sending;
    if (!buffer.length) return;
    const batch = buffer.splice(0, size);
    sending = sink
      .send(batch)
      .then(() => void (failures = 0))
      .catch((e) => {
        failures++;
        retryAt = Date.now() + Math.min(every * 2 ** failures, 60_000);
        buffer = [...batch, ...buffer];
        o.logger?.warn('Log streaming failed; it will retry', { error: String(e), failures });
      })
      .finally(() => (sending = null));
    await sending;
    if (buffer.length >= size && failures === 0) await flush();
  };
  const timer = setInterval(() => {
    // Backs off while the sink fails, up to a minute between tries.
    if (Date.now() < retryAt) return;
    void flush();
  }, every);
  const off = runtime.on('*', (e) => {
    if (o.types && !o.types.includes(e.type)) return;
    if (!tenant(e.tenantId)) return;
    buffer.push(forLogs(e));
    if (buffer.length > max) {
      dropped += buffer.length - max;
      buffer = buffer.slice(-max);
    }
    if (buffer.length >= size) void flush();
  });
  return {
    flush,
    async stop() {
      off();
      clearInterval(timer);
      await flush();
    },
    get dropped() {
      return dropped;
    },
  };
}

async function post(fetch: Fetch, url: string, headers: Record<string, string>, body: string): Promise<void> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
  if (!res.ok) throw new Error(`The log service answered ${res.status}`);
}

/** Any HTTP intake that takes a JSON array of events. */
export function httpSink(o: { url: string; headers?: Record<string, string>; fetch?: Fetch } & GuardOptions): LogSink {
  const f = o.fetch ?? guarded(o);
  return { send: (batch) => post(f, o.url, o.headers ?? {}, JSON.stringify(batch)) };
}

/** Datadog's logs intake (v2): one log per event, tagged with its type, tenant and workflow. */
export function datadogSink(o: { apiKey: string; site?: string; service?: string; tags?: string[]; fetch?: Fetch } & GuardOptions): LogSink {
  const f = o.fetch ?? guarded(o);
  const url = `https://http-intake.logs.${o.site ?? 'datadoghq.com'}/api/v2/logs`;
  return {
    send: (batch) =>
      post(
        f,
        url,
        { 'DD-API-KEY': o.apiKey },
        JSON.stringify(
          batch.map((e) => ({
            ddsource: 'kraftwizard',
            service: o.service ?? 'workflows',
            ddtags: [`event:${e.type}`, `tenant:${e.tenantId}`, `workflow:${e.workflowId}`, ...(o.tags ?? [])].join(','),
            status: e.type.endsWith('failed') || e.type === 'run.timed_out' ? 'error' : 'info',
            message: `${e.type}${e.nodeId ? ` ${e.nodeId}` : ''}`,
            date: e.at,
            kw: e,
          }))
        )
      ),
  };
}

/** Splunk's HTTP Event Collector: one event per line, with its time in seconds. */
export function splunkSink(o: { url: string; token: string; index?: string; fetch?: Fetch } & GuardOptions): LogSink {
  const f = o.fetch ?? guarded(o);
  return {
    send: (batch) =>
      post(
        f,
        `${o.url.replace(/\/$/, '')}/services/collector/event`,
        { authorization: `Splunk ${o.token}` },
        batch.map((e) => JSON.stringify({ time: Date.parse(e.at) / 1000, sourcetype: 'kraftwizard:run-event', ...(o.index ? { index: o.index } : {}), event: e })).join('\n')
      ),
  };
}

/** A sink that keeps batches in a list: a fake, for tests and demos. */
export function memorySink(): LogSink & { batches: RunEvent[][] } {
  const batches: RunEvent[][] = [];
  return { batches, send: async (b) => void batches.push(b) };
}
