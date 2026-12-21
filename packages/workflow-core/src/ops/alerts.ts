/**
 * Alert rules: failed runs, slow runs, missed schedules and
 * connection problems, from the runtime's events, sent to channels the host
 * defines — an email, a chat message, a pager. Nothing is sent anywhere else.
 */
import type { EventListener } from '../runtime/engine';
import type { RunEvent, RunEventType, Logger } from '../runtime/types';

/** A rule: what to watch, for which workflow (any without one). */
export type AlertRule =
  | { kind: 'failedRuns'; workflowId?: string; /** Failures within the window before it alerts; 1 by default. */ threshold?: number; windowMinutes?: number }
  | { kind: 'slowRuns'; workflowId?: string; /** A run longer than this, start to end, alerts. */ seconds: number }
  | { kind: 'missedSchedules'; workflowId?: string }
  | { kind: 'connectionProblems' };

/** What a channel receives. */
export interface Alert {
  id: string;
  rule: AlertRule['kind'];
  tenantId: string;
  workflowId?: string;
  /** For people. */
  message: string;
  at: string;
  /** The runs behind it, newest last. */
  runIds: string[];
  connectionId?: string;
}

/** Where alerts go: the host's email, chat or pager. A channel that throws is logged and the others still get the alert. */
export type AlertChannel = (alert: Alert) => void | Promise<void>;

let seq = 0;

/**
 * Watches the runtime's events for the rules — the same for every tenant, or
 * per tenant — and sends each alert to every channel. The same rule for the
 * same workflow alerts at most once per `cooldownMinutes` (15). Returns a
 * function that stops watching.
 */
export function watchAlerts(
  runtime: { on(type: RunEventType | '*', fn: EventListener): () => void },
  o: { rules: AlertRule[] | ((tenantId: string) => AlertRule[]); channels: AlertChannel[]; cooldownMinutes?: number; now?: () => number; logger?: Logger }
): () => void {
  const now = o.now ?? Date.now;
  const cooldown = (o.cooldownMinutes ?? 15) * 60_000;
  const rulesFor = (tenantId: string) => (typeof o.rules === 'function' ? o.rules(tenantId) : o.rules);
  const started = new Map<string, number>();
  const failures = new Map<string, Array<{ at: number; runId: string }>>();
  const last = new Map<string, number>();

  const send = (a: Omit<Alert, 'id' | 'at'>, key: string) => {
    const t = now();
    if (t - (last.get(key) ?? -Infinity) < cooldown) return;
    last.set(key, t);
    const alert: Alert = { id: `alt_${t.toString(36)}${(++seq).toString(36)}`, at: new Date(t).toISOString(), ...a };
    for (const ch of o.channels) {
      Promise.resolve()
        .then(() => ch(alert))
        .catch((e) => o.logger?.error('An alert channel failed', { rule: alert.rule, error: String(e) }));
    }
  };
  const applies = (r: { workflowId?: string }, e: RunEvent) => !r.workflowId || r.workflowId === e.workflowId;

  return runtime.on('*', (e) => {
    if (e.type === 'run.started') {
      started.set(e.runId, Date.parse(e.at));
      if (started.size > 50_000) started.delete(started.keys().next().value!);
      return;
    }
    for (const r of rulesFor(e.tenantId)) {
      if (r.kind === 'failedRuns' && (e.type === 'run.failed' || e.type === 'run.timed_out') && applies(r, e)) {
        const key = `${e.tenantId}\u0000failed\u0000${r.workflowId ?? e.workflowId}`;
        const window = (r.windowMinutes ?? 60) * 60_000;
        const list = [...(failures.get(key) ?? []).filter((f) => now() - f.at < window), { at: now(), runId: e.runId }];
        failures.set(key, list);
        const threshold = r.threshold ?? 1;
        if (list.length >= threshold) {
          send({ rule: 'failedRuns', tenantId: e.tenantId, workflowId: e.workflowId, runIds: list.map((f) => f.runId), message: threshold === 1 ? `A run of ${e.workflowId} ${e.type === 'run.timed_out' ? 'timed out' : 'failed'}` : `${list.length} runs of ${e.workflowId} failed in ${r.windowMinutes ?? 60} minutes` }, key);
        }
      } else if (r.kind === 'slowRuns' && ['run.succeeded', 'run.failed', 'run.filtered', 'run.timed_out'].includes(e.type) && applies(r, e)) {
        const from = started.get(e.runId);
        if (from === undefined) continue;
        const seconds = (Date.parse(e.at) - from) / 1000;
        if (seconds > r.seconds) send({ rule: 'slowRuns', tenantId: e.tenantId, workflowId: e.workflowId, runIds: [e.runId], message: `A run of ${e.workflowId} took ${Math.round(seconds)} s, over ${r.seconds} s` }, `${e.tenantId}\u0000slow\u0000${e.workflowId}`);
      } else if (r.kind === 'missedSchedules' && e.type === 'schedule.missed' && applies(r, e)) {
        send({ rule: 'missedSchedules', tenantId: e.tenantId, workflowId: e.workflowId, runIds: [], message: `${e.workflowId} missed a scheduled run due ${String(e.data?.due ?? '')}` }, `${e.tenantId}\u0000missed\u0000${e.workflowId}`);
      } else if (r.kind === 'connectionProblems' && e.type === 'connection.needsReauth') {
        const connectionId = String(e.data?.connectionId ?? '');
        send({ rule: 'connectionProblems', tenantId: e.tenantId, workflowId: e.workflowId, runIds: [e.runId], connectionId, message: `Connection ${connectionId} needs reconnecting` }, `${e.tenantId}\u0000conn\u0000${connectionId}`);
      }
    }
    if (['run.succeeded', 'run.failed', 'run.filtered', 'run.timed_out', 'run.cancelled'].includes(e.type)) started.delete(e.runId);
  });
}

/** An alert channel that keeps alerts in a list: a fake, for tests and demos. */
export function memoryChannel(): AlertChannel & { alerts: Alert[] } {
  const alerts: Alert[] = [];
  const ch = ((a: Alert) => void alerts.push(a)) as AlertChannel & { alerts: Alert[] };
  ch.alerts = alerts;
  return ch;
}
