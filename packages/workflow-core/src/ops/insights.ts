/**
 * Insights: success rates, durations and volumes per workflow, built
 * from the host's own run history through the runtime — no data leaves the
 * host.
 */
import type { RunFilter, RunMode, RunRecord } from '../runtime/types';

/** One workflow's numbers over the period, and its volume per bucket. */
export interface WorkflowInsight {
  workflowId: string;
  runs: number;
  succeeded: number;
  failed: number;
  /** Filtered, cancelled, waiting and running ones. */
  other: number;
  /** Succeeded out of finished-as-succeeded-or-failed, 0 to 1; null with neither. */
  successRate: number | null;
  /** Of finished runs, start to end. */
  durationMs: { p50: number; p95: number; avg: number } | null;
  series: Array<{ at: string; runs: number; failed: number }>;
}

/** What {@link insights} returns. */
export interface Insights {
  from: string;
  to: string;
  bucket: 'hour' | 'day';
  workflows: WorkflowInsight[];
  totals: Omit<WorkflowInsight, 'workflowId' | 'series'>;
}

const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

function summarise(runs: RunRecord[]) {
  const succeeded = runs.filter((r) => r.status === 'succeeded').length;
  const failed = runs.filter((r) => r.status === 'failed' || r.status === 'timed_out').length;
  const d = runs.filter((r) => r.startedAt && r.endedAt).map((r) => Date.parse(r.endedAt!) - Date.parse(r.startedAt!)).sort((a, b) => a - b);
  return {
    runs: runs.length,
    succeeded,
    failed,
    other: runs.length - succeeded - failed,
    successRate: succeeded + failed ? succeeded / (succeeded + failed) : null,
    durationMs: d.length ? { p50: pct(d, 50), p95: pct(d, 95), avg: Math.round(d.reduce((a, b) => a + b, 0) / d.length) } : null,
  };
}

/** Per-workflow numbers for a tenant's runs queued between `from` and `to`. Production runs unless `mode` says otherwise. */
export async function insights(
  runtime: { list(tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number }): Promise<{ items: RunRecord[]; cursor?: string }> },
  tenantId: string,
  o: { from: string; to: string; workflowId?: string; bucket?: 'hour' | 'day'; mode?: RunMode }
): Promise<Insights> {
  const runs: RunRecord[] = [];
  let cursor: string | undefined;
  do {
    const page = await runtime.list(tenantId, { from: o.from, to: o.to, mode: o.mode ?? 'production', ...(o.workflowId ? { workflowId: o.workflowId } : {}) }, { cursor, limit: 200 });
    runs.push(...page.items);
    cursor = page.cursor;
  } while (cursor);
  const bucket = o.bucket ?? 'day';
  const span = bucket === 'hour' ? 3_600_000 : 86_400_000;
  const start = Math.floor(Date.parse(o.from) / span) * span;
  const end = Date.parse(o.to);
  const byWorkflow = new Map<string, RunRecord[]>();
  for (const r of runs) byWorkflow.set(r.workflowId, [...(byWorkflow.get(r.workflowId) ?? []), r]);
  const workflows = [...byWorkflow].map(([workflowId, list]) => {
    const series: WorkflowInsight['series'] = [];
    for (let t = start; t <= end; t += span) {
      const inBucket = list.filter((r) => Date.parse(r.queuedAt) >= t && Date.parse(r.queuedAt) < t + span);
      series.push({ at: new Date(t).toISOString(), runs: inBucket.length, failed: inBucket.filter((r) => r.status === 'failed' || r.status === 'timed_out').length });
    }
    return { workflowId, ...summarise(list), series };
  });
  workflows.sort((a, b) => b.runs - a.runs || a.workflowId.localeCompare(b.workflowId));
  return { from: o.from, to: o.to, bucket, workflows, totals: summarise(runs) };
}
