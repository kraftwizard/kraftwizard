/**
 * Inbound rate limits: per-tenant limits on what arrives from
 * outside — webhook deliveries, resume tokens and decisions, app events and
 * starts — checked before anything is queued. The runtime calls the host's
 * `inboundLimit` hook; `memoryInboundLimiter` here suits one process, and
 * `postgresInboundLimiter` (the ./postgres entry) shares counts between
 * instances. A gateway in front of the host can do the same job.
 */

/**
 * What arrived: a webhook delivery that passed verification, one that didn't
 * (`webhook.unverified`: a bad or missing signature or token, or a
 * request no active workflow listens for, counted apart so a flood of them
 * can't use up the tenant's `webhook` limit), a resume token or decision, an
 * app event, or a start.
 */
export type InboundKind = 'webhook' | 'webhook.unverified' | 'resume' | 'event' | 'start';

/** One request from outside, as the limit sees it. */
export interface InboundRequest {
  tenantId: string;
  kind: InboundKind;
  workflowId?: string;
}

/** Allowed, or refused with how long to wait. */
export type InboundVerdict = boolean | { allowed: boolean; retryAfterSeconds?: number };

/** The host's limit: allows or refuses a request from outside. */
export type InboundLimit = (r: InboundRequest) => InboundVerdict | Promise<InboundVerdict>;

/** Requests a minute for a tenant and kind; Infinity (or 0) means no limit. */
export type PerMinute = number | ((r: InboundRequest) => number);

/** Fixed one-minute windows counted in this process's memory. For one instance, or tests. */
export function memoryInboundLimiter(o: { perMinute: PerMinute; now?: () => number }): InboundLimit {
  const counts = new Map<string, { window: number; n: number }>();
  const now = o.now ?? Date.now;
  return (r) => {
    const max = typeof o.perMinute === 'function' ? o.perMinute(r) : o.perMinute;
    if (!max || !Number.isFinite(max)) return true;
    const t = now();
    const window = Math.floor(t / 60_000);
    const key = `${r.tenantId}\u0000${r.kind}`;
    const c = counts.get(key);
    const n = c && c.window === window ? c.n + 1 : 1;
    counts.set(key, { window, n });
    if (counts.size > 50_000) for (const [k, v] of counts) if (v.window < window) counts.delete(k);
    return n <= max ? true : { allowed: false, retryAfterSeconds: Math.ceil(((window + 1) * 60_000 - t) / 1000) };
  };
}

export const verdictAllows = (v: InboundVerdict): boolean => (typeof v === 'boolean' ? v : v.allowed);
export const retryAfter = (v: InboundVerdict): number => (typeof v === 'object' && v.retryAfterSeconds ? v.retryAfterSeconds : 60);
