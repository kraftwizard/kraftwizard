/**
 * Parallel branches. A run has one running branch — `next`,
 * `loops`, `attempt` and `resume` in its state, as before — and the others in
 * `state.branches`. Each job runs one step of the next ready branch in turn,
 * so branches interleave; a branch that waits, retries after a backoff or
 * reaches a Merge set to wait for every branch steps aside, and the run only
 * waits once every branch does.
 */
import type { Branch, RunRecord, RunState, StoredRun, WaitRecord } from './types';

/** Every wait still pending: a parallel run's waits, or the run's one wait. */
export const pendingWaits = (run: RunRecord): WaitRecord[] => run.waits ?? (run.waiting ? [run.waiting] : []);

/** Whether a branch can run now: not at a Merge, not waiting, past any backoff. */
export const isReady = (b: Branch, state: RunState, now: number): boolean =>
  !!b.next && !b.join && (!b.waitId || !!state.resumes?.[b.waitId]) && (b.notBefore ?? 0) <= now;

/** When a branch that isn't waiting for anything outside can run next, if ever. */
export const readyAt = (b: Branch, state: RunState, now: number): number | null =>
  !b.next || b.join || (b.waitId && !state.resumes?.[b.waitId]) ? null : Math.max(now, b.notBefore ?? now);

/** Steps the running branch aside, with why. */
export function park(state: RunState, why: Pick<Branch, 'waitId' | 'join' | 'notBefore'>): void {
  if (!state.next) return;
  (state.branches ??= []).push({
    next: state.next,
    loops: state.loops,
    attempt: state.attempt,
    ...(state.resume ? { resume: state.resume } : {}),
    ...(state.retrying ? { retrying: true } : {}),
    ...why,
  });
  clearRunning(state);
}

/** No branch is running. */
export function clearRunning(state: RunState): void {
  state.next = null;
  state.loops = [];
  state.attempt = 0;
  delete state.resume;
  delete state.retrying;
}

/** Makes branch `i` the running one; the running one, if any, goes to the back of the line. */
export function activate(state: RunState, i: number): void {
  const list = state.branches!;
  const [b] = list.splice(i, 1);
  park(state, {});
  state.next = b.next;
  state.loops = b.loops;
  state.attempt = b.attempt;
  const resumed = b.waitId ? state.resumes?.[b.waitId] : undefined;
  if (b.waitId && state.resumes) {
    delete state.resumes[b.waitId];
    if (!Object.keys(state.resumes).length) delete state.resumes;
  }
  if (resumed ?? b.resume) state.resume = resumed ?? b.resume;
  if (b.retrying) state.retrying = true;
  if (!list.length) delete state.branches;
}

/**
 * Ends a pending wait: the run's own, or a parallel branch's, which then
 * runs again with `resume`. True when the run was waiting and now needs a
 * job to continue.
 */
export function release(s: StoredRun, w: WaitRecord, resume: NonNullable<RunState['resume']>): boolean {
  const { run, state } = s;
  if (run.waits) {
    run.waits = run.waits.filter((x) => x.id !== w.id);
    if (!run.waits.length) delete run.waits;
    (state.resumes ??= {})[w.id] = resume;
  } else state.resume = resume;
  run.waiting = undefined;
  if (run.status !== 'waiting') return false;
  run.status = 'running';
  return true;
}

/**
 * A worker's save lost to a newer save of a parallel run. When that newer
 * save only ended a branch's wait, or changed a pending wait (a vote, a
 * reminder), carries those changes onto the worker's version so its step
 * isn't thrown away. Returns null when the newer save was anything else —
 * another worker's step, a pause, a cancel — and the worker's save must lose;
 * otherwise whether the run, which the worker had set waiting, can now run.
 */
export function rebase(mine: StoredRun, fresh: StoredRun): { wake: boolean } | null {
  if (!['running', 'waiting'].includes(fresh.run.status) || (fresh.state.tick ?? 0) !== (mine.state.tick ?? 0) - 1) return null;
  for (const [id, r] of Object.entries(fresh.state.resumes ?? {})) (mine.state.resumes ??= {})[id] = r;
  const released = new Set(Object.keys(mine.state.resumes ?? {}));
  const latest = new Map((fresh.run.waits ?? []).map((w) => [w.id, w]));
  const waits = (mine.run.waits ?? []).filter((w) => !released.has(w.id)).map((w) => latest.get(w.id) ?? w);
  if (waits.length) mine.run.waits = waits;
  else delete mine.run.waits;
  mine.rev = fresh.rev;
  if (mine.run.status !== 'waiting') return { wake: false };
  const now = Date.now();
  if ((mine.state.branches ?? []).some((b) => readyAt(b, mine.state, now) !== null)) {
    mine.run.status = 'running';
    mine.run.waiting = undefined;
    return { wake: true };
  }
  mine.run.waiting = mine.run.waits?.[0];
  return { wake: false };
}
