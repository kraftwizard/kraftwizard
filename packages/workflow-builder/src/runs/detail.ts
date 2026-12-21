/**
 * Helpers only the inspector's side panel uses, so they load with it:
 * a step's duration and input, and a timeline built from the record when the
 * host passes no events.
 */
import { ancestors, indexGraph, topoOrder, type RunEvent, type RunRecord, type StepRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { isFinal, pendingWaits } from './format';

export function stepDuration(s: StepRecord): number | null {
  const first = s.attempts[0];
  const last = s.attempts[s.attempts.length - 1];
  if (!first?.startedAt || !last?.endedAt) return null;
  const ms = Date.parse(last.endedAt) - Date.parse(first.startedAt);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

/* -------------------------------- step input -------------------------------- */

/** What a step could read: the trigger's payload, or the outputs of the steps before it. */
export function stepInput(def: WorkflowDefinition, record: RunRecord, id: string): Record<string, unknown> {
  if (id === record.trigger?.nodeId) return { [id]: record.input };
  const index = indexGraph(def);
  if (!index.byId.has(id)) return {};
  const before = ancestors(def, id, index);
  const out: Record<string, unknown> = {};
  for (const x of topoOrder(def, index)) {
    if (!before.has(x)) continue;
    if (x === record.trigger?.nodeId) out[x] = record.input;
    else if (record.steps[x]?.output !== undefined) out[x] = record.steps[x].output;
  }
  return out;
}

/* --------------------------------- timeline --------------------------------- */

export interface TimelineEntry {
  at: string;
  nodeId?: string;
  /** A RunEvent type, e.g. `step.failed`. */
  type: string;
  message?: string;
  /** The error's code, when the message is an error's. */
  code?: string;
  tone?: 'bad' | 'warn';
  /** What "Copy as JSON" copies. */
  raw: unknown;
}

const BAD = new Set(['run.failed', 'run.timed_out', 'step.failed', 'approval.expired', 'schedule.missed', 'connection.needsReauth', 'limit.reached']);

/** Timeline entries from the host's events, in time order. */
export function timelineFromEvents(events: readonly RunEvent[]): TimelineEntry[] {
  return [...events]
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Date.parse(a.e.at) - Date.parse(b.e.at) || a.i - b.i)
    .map(({ e }) => {
      const d = e.data ?? {};
      const err = d.error as { message?: unknown; code?: unknown } | undefined;
      const message = typeof d.message === 'string' ? d.message : typeof err?.message === 'string' ? err.message : undefined;
      const code = typeof d.message !== 'string' && typeof err?.code === 'string' ? err.code : undefined;
      const retry = e.type === 'step.failed' && d.willRetry === true;
      // Held by the host's pause switch, apart from a pause by hand (RUN-16).
      const type = e.type === 'run.paused' && d.by === 'switch' ? 'run.held' : e.type;
      return { at: e.at, nodeId: e.nodeId, type, message, code, tone: retry ? 'warn' : BAD.has(e.type) ? 'bad' : undefined, raw: e };
    });
}

/** Timeline entries rebuilt from the record alone: the run's start and end, and each step's attempts. */
export function timelineFromRecord(def: WorkflowDefinition, r: RunRecord): TimelineEntry[] {
  const out: TimelineEntry[] = [];
  const order = new Map(topoOrder(def).map((id, i) => [id, i]));
  if (r.queuedAt) out.push({ at: r.queuedAt, type: 'run.queued', raw: { type: 'run.queued', at: r.queuedAt } });
  if (r.startedAt) out.push({ at: r.startedAt, type: 'run.started', raw: { type: 'run.started', at: r.startedAt } });
  const ids = Object.keys(r.steps).sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9));
  for (const id of ids) {
    const s = r.steps[id];
    s.attempts.forEach((a, i) => {
      const last = i === s.attempts.length - 1;
      out.push({ at: a.startedAt, nodeId: id, type: 'step.started', raw: { nodeId: id, attempt: i + 1, ...a } });
      if (!a.endedAt) return;
      if (a.error) {
        out.push({ at: a.endedAt, nodeId: id, type: 'step.failed', message: a.error.message, code: a.error.code, tone: last && s.status === 'failed' ? 'bad' : 'warn', raw: { nodeId: id, attempt: i + 1, ...a } });
      } else if (last && s.status === 'waiting') {
        out.push({ at: a.endedAt, nodeId: id, type: 'step.waiting', raw: { nodeId: id, ...a } });
      } else if (last && s.status === 'succeeded') {
        out.push({ at: a.endedAt, nodeId: id, type: 'step.succeeded', message: s.warning, tone: s.warning ? 'warn' : undefined, raw: { nodeId: id, port: s.port, ...a } });
      }
    });
  }
  for (const w of pendingWaits(r)) out.push({ at: w.since, nodeId: w.nodeId, type: 'run.waiting', message: w.message, raw: { ...w, tokenHashes: undefined } });
  if (r.endedAt && isFinal(r.status)) out.push({ at: r.endedAt, type: `run.${r.status}`, message: r.error?.message, code: r.error?.code, tone: r.status === 'failed' || r.status === 'timed_out' ? 'bad' : undefined, raw: { type: `run.${r.status}`, at: r.endedAt, error: r.error } });
  return out.map((e, i) => ({ e, i })).sort((a, b) => Date.parse(a.e.at) - Date.parse(b.e.at) || a.i - b.i).map(({ e }) => e);
}
