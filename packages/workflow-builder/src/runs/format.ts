/**
 * Helpers the run inspector and the run list share: times in the viewer's
 * time zone (UTC on hover), durations, status badges, masking of sensitive
 * paths and the run actions a record allows. What only the side
 * panel uses is in detail.ts, which loads with it.
 */
import { FINAL_STATUSES, type RunRecord, type WaitRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { intlLocale, type Translate } from '../i18n/translate';

/** Badge colour classes by run or step status. */
export const STATUS_BADGE: Record<string, string> = {
  succeeded: 'kw-success',
  failed: 'kw-danger',
  timed_out: 'kw-danger',
  waiting: 'kw-warning',
  running: 'kw-info',
  queued: 'kw-info',
  paused: '',
  held: 'kw-warning',
  cancelled: '',
  filtered: '',
  skipped: '',
  pending: '',
};

export const isFinal = (status: string) => (FINAL_STATUSES as readonly string[]).includes(status);

/** Who the host's context is for: a new tenant or user loads and subscribes again, a new object with the same ones doesn't. */
export const contextKey = (c: { tenantId?: string; userId?: string } | undefined) => (c ? `${c.tenantId ?? ''}\n${c.userId ?? ''}` : '');

export const fmtMs = (ms: number) =>
  ms < 1000 ? `${Math.round(ms)} ms` : ms < 60_000 ? `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s` : ms < 3_600_000 ? `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s` : `${Math.floor(ms / 3_600_000)} h ${Math.round((ms % 3_600_000) / 60_000)} min`;

/** A time in the viewer's zone, and the same time in UTC for the tooltip. */
export function formatTime(iso: string, t: Translate, o: { seconds?: boolean } = {}): { local: string; utc: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { local: iso, utc: iso };
  const local = new Intl.DateTimeFormat(intlLocale(t.locale), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: o.seconds === false ? undefined : '2-digit',
  }).format(d);
  return { local, utc: `${d.toISOString().slice(0, 19).replace('T', ' ')} ${t('ins.utc')}` };
}

/** "5 minutes ago", in the viewer's language. */
export function relTime(iso: string, t: Translate, now = Date.now()): string {
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(t.locale, { numeric: 'auto' });
  if (Math.abs(s) < 45) return rtf.format(0, 'second');
  if (Math.abs(s) < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (Math.abs(s) < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86400), 'day');
}

/** Wall-clock time from start to end; for a run still going, null. */
export function runDuration(r: Pick<RunRecord, 'startedAt' | 'endedAt'>): number | null {
  if (!r.startedAt || !r.endedAt) return null;
  const ms = Date.parse(r.endedAt) - Date.parse(r.startedAt);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

/** "Test · dry", "Test · live" or "Production". */
export function modeLabel(r: Pick<RunRecord, 'mode' | 'testMode'>, t: Translate): string {
  if (r.mode !== 'test') return t('ins.prod');
  return `${t('ins.test')} · ${r.testMode === 'live' ? t('ins.liveMode', null, 'live') : t('ins.dry')}`;
}

export function versionLabel(r: Pick<RunRecord, 'version'>, t: Translate): string {
  return r.version == null ? t('ins.draft', null, 'Draft') : t('ins.version', { v: r.version });
}

/* ---------------------------------- masking --------------------------------- */

/**
 * The host's sensitive paths, with `form.` and `trigger.` also pointing at the
 * trigger step (whose output is the run's input), so `form.phone` masks the
 * phone wherever the trigger's data shows.
 */
export function sensitivePaths(def: Pick<WorkflowDefinition, 'nodes'>, triggerId: string | undefined, paths: readonly string[] | undefined): string[] {
  if (!paths?.length) return [];
  const trig = triggerId ?? def.nodes[0]?.id;
  const out = new Set<string>();
  for (const p of paths) {
    out.add(p);
    const m = /^(form|trigger|input)\.(.+)$/.exec(p);
    if (m && trig) out.add(`${trig}.${m[2]}`);
  }
  return [...out];
}

/** A copy of `data` with each dotted path that exists replaced by the masked text. */
export function maskPaths<T>(data: T, paths: readonly string[], masked: string): T {
  if (!paths.length || !data || typeof data !== 'object') return data;
  const out = JSON.parse(JSON.stringify(data)) as T;
  for (const p of paths) {
    const parts = p.split('.');
    let cur: unknown = out;
    for (let i = 0; i < parts.length - 1 && cur; i++) cur = typeof cur === 'object' ? (cur as Record<string, unknown>)[parts[i]] : undefined;
    const last = parts[parts.length - 1];
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, last)) (cur as Record<string, unknown>)[last] = masked;
  }
  return out;
}

/* --------------------------------- actions --------------------------------- */

export type RunActionId = 'retry' | 'rerun' | 'skip' | 'approve' | 'reject' | 'pause' | 'resume' | 'cancel';

export interface RunActionCallbacks {
  onRetry?: unknown;
  onSkip?: unknown;
  onRerun?: unknown;
  onCancel?: unknown;
  onPause?: unknown;
  onResume?: unknown;
  onDecide?: unknown;
}

/** Every wait still pending: a parallel run's, or the run's one wait. */
export const pendingWaits = (r: RunRecord): WaitRecord[] => r.waits ?? (r.waiting ? [r.waiting] : []);

/**
 * The approval Approve and Reject act on: the only one pending, or — when
 * parallel branches wait for several — the selected step's.
 */
export function approvalToDecide(r: RunRecord | null, selected?: string | null): WaitRecord | undefined {
  if (!r || isFinal(r.status)) return undefined;
  const open = pendingWaits(r).filter((w) => w.kind === 'approval');
  return open.length === 1 ? open[0] : open.find((w) => w.nodeId === selected);
}

/** The actions this record's status allows, given the host's callbacks. */
export function allowedActions(r: RunRecord | null, cb: RunActionCallbacks, canAct: boolean, selected?: string | null): RunActionId[] {
  if (!r || !canAct) return [];
  const a: RunActionId[] = [];
  if ((r.status === 'failed' || r.status === 'timed_out') && cb.onRetry) a.push('retry');
  // INS-10: only a run that failed at a step, and kept its data, can skip it.
  if ((r.status === 'failed' || r.status === 'timed_out') && r.error?.nodeId && !r.hashedPaths?.length && cb.onSkip) a.push('skip');
  // VER-14: the same input, on the workflow's current version.
  if ((r.status === 'failed' || r.status === 'timed_out') && !r.hashedPaths?.length && cb.onRerun) a.push('rerun');
  if (r.status !== 'paused' && approvalToDecide(r, selected) && cb.onDecide) a.push('approve', 'reject');
  if ((r.status === 'running' || r.status === 'queued' || r.status === 'waiting') && cb.onPause) a.push('pause');
  if (r.status === 'paused' && cb.onResume) a.push('resume');
  if (!isFinal(r.status) && cb.onCancel) a.push('cancel');
  return a;
}
