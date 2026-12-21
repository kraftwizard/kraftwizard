/**
 * Flow control: a workflow's priority, throttle, debounce and
 * batching, and limits on the steps that use a connection or a provider —
 * the format's half, which `validate()` checks.
 */
import { templateIssues } from '@kraftwizard/expressions';

/** A workflow's flow control, in `settings.flow`. */
export interface FlowControl {
  /** Where this workflow's jobs go in the tenant's own line: `high` ahead, `low` behind. */
  priority?: 'low' | 'normal' | 'high';
  /** At most `limit` runs start per `seconds`, per `key`; the others wait for the next window. */
  throttle?: { limit: number; seconds: number; key?: string };
  /** Of runs with the same `key` that start within `seconds` of the next, only the last runs; the others end as filtered. */
  debounce?: { seconds: number; key?: string };
  /** Triggers within the same `seconds` window, up to `size`, start one run whose trigger output is `{ items }`. */
  batch?: { size: number; seconds: number; key?: string };
  /** At most `limit` steps per `seconds` that use a `connection`, or whose type starts with a `provider` (`slack`, `http`). */
  steps?: Array<{ connection?: string; provider?: string; limit: number; seconds: number }>;
}

const DAY = 86_400;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** What's wrong with a workflow's flow control, as `[path, message]` pairs under `/settings/flow`; empty when it's fine. */
export function flowProblems(flow: unknown): Array<[string, string]> {
  if (!isObject(flow)) return [['', 'Flow control is an object']];
  const out: Array<[string, string]> = [];
  const key = (path: string, v: unknown) => {
    if (v === undefined) return;
    if (typeof v !== 'string') out.push([path, 'A key is text, usually a {{ }} reference']);
    else for (const t of templateIssues(v)) out.push([path, t.message]);
  };
  if (flow.priority !== undefined && !['low', 'normal', 'high'].includes(String(flow.priority))) out.push(['/priority', 'Priority is low, normal or high']);
  const t = flow.throttle;
  if (t !== undefined) {
    if (!isObject(t) || !whole(t.limit, 1, 100_000) || !whole(t.seconds, 1, DAY)) out.push(['/throttle', 'A throttle is a limit of runs from 1 and a window of 1 to 86,400 seconds']);
    else key('/throttle/key', t.key);
  }
  const d = flow.debounce;
  if (d !== undefined) {
    if (!isObject(d) || !whole(d.seconds, 1, DAY)) out.push(['/debounce', 'Debounce waits 1 to 86,400 seconds']);
    else key('/debounce/key', d.key);
  }
  const b = flow.batch;
  if (b !== undefined) {
    if (!isObject(b) || !whole(b.size, 2, 1000) || !whole(b.seconds, 1, DAY)) out.push(['/batch', 'A batch takes 2 to 1,000 triggers over 1 to 86,400 seconds']);
    else key('/batch/key', b.key);
  }
  if (b !== undefined && d !== undefined) out.push(['', 'Batching and debounce can’t be used together']);
  if (flow.steps !== undefined) {
    if (!Array.isArray(flow.steps)) out.push(['/steps', 'Step limits are a list']);
    else
      flow.steps.forEach((r, i) => {
        if (!isObject(r) || !whole(r.limit, 1, 100_000) || !whole(r.seconds, 1, DAY)) out.push([`/steps/${i}`, 'A step limit is a limit from 1 and a window of 1 to 86,400 seconds']);
        else if (typeof r.connection === 'string' === (typeof r.provider === 'string') || !String(r.connection ?? r.provider).trim()) out.push([`/steps/${i}`, 'A step limit names one connection or one provider']);
      });
  }
  return out;
}
