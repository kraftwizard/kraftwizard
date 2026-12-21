/**
 * The test-run panel under the canvas: status, mode, duration and
 * step count, then one log row per step that ran. Selecting a row selects the
 * step on the canvas; a failed step offers Fix it.
 */
import { Fragment } from 'react';
import { portsOf, type RunRecord, type StepRecord } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { errorText, loadErrorStrings } from '../../i18n';
import { useStrings } from '../../i18n/useStrings';
import { useBuilder, useEditor, useUi, type TestRunState } from '../context';
import { outcomeSteps } from './testRun';
import { clock, fmtMs, plural } from './format';

export type LineStatus = 'running' | 'success' | 'warning' | 'error' | 'retry' | 'skipped' | 'waiting';

export interface LogRow {
  nodeId: string;
  status: LineStatus;
  /** When the step started, ms since epoch. */
  at?: number;
  ms?: number;
  message?: string;
  /** The error's code, to show it in the editor's language. */
  code?: string;
  retries: number;
  /** For each: how many items it went through. */
  items?: number;
  record?: StepRecord;
  /** Each retry: the attempt that failed, when, its error and the wait before the next. */
  retryLines?: Array<{ attempt: number; at?: number; message?: string; code?: string; wait?: number }>;
  /** The field the error names, when it names one. */
  field?: string;
}

const ICONS: Record<LineStatus, string> = {
  running: 'loader',
  success: 'check-circle',
  warning: 'alert',
  error: 'x-circle',
  retry: 'retry',
  skipped: 'minus',
  waiting: 'hourglass',
};

const FROM_EVENT: Record<string, LineStatus> = {
  started: 'running',
  succeeded: 'success',
  failed: 'error',
  retry: 'retry',
  skipped: 'skipped',
  waiting: 'waiting',
};

function statusOf(r: StepRecord): LineStatus {
  if (r.status === 'succeeded') return r.warning ? 'warning' : 'success';
  if (r.status === 'failed') return 'error';
  if (r.status === 'skipped') return 'skipped';
  if (r.status === 'waiting') return 'waiting';
  return 'running';
}

const startOf = (r: StepRecord) => (r.attempts[0]?.startedAt ? Date.parse(r.attempts[0].startedAt) : undefined);

function durationOf(r: StepRecord): number | undefined {
  const a = r.attempts[0]?.startedAt;
  const b = r.attempts[r.attempts.length - 1]?.endedAt;
  return a && b ? Math.max(0, Date.parse(b) - Date.parse(a)) : undefined;
}

/**
 * One row per step, in the order the steps ran: the log while the run is
 * under way, the run record once it has finished.
 */
export function logRows(run: Pick<TestRunState, 'log' | 'record'>): LogRow[] {
  const order: string[] = [];
  const seen = new Set<string>();
  for (const l of run.log) {
    if (!seen.has(l.nodeId)) {
      seen.add(l.nodeId);
      order.push(l.nodeId);
    }
  }
  const steps = run.record?.steps ?? {};
  const rest = Object.keys(steps)
    .filter((id) => !seen.has(id))
    .sort((a, b) => (startOf(steps[a]) ?? Infinity) - (startOf(steps[b]) ?? Infinity));
  order.push(...rest);
  return order.map((nodeId) => {
    const rec = steps[nodeId];
    const events = run.log.filter((l) => l.nodeId === nodeId);
    const last = events[events.length - 1];
    const tries = events.filter((e) => e.status === 'retry');
    const field = [...events].reverse().find((e) => e.field)?.field;
    if (rec) {
      const lastErr = rec.attempts[rec.attempts.length - 1]?.error;
      const runErr = run.record?.error?.nodeId === nodeId ? run.record.error : undefined;
      const failed = lastErr ?? runErr ?? last;
      // Every attempt but the last was retried; the engine's announced wait beats the gap, which a test run skips.
      const retryLines = rec.attempts.slice(0, -1).map((a, i) => {
        const end = a.endedAt ? Date.parse(a.endedAt) : undefined;
        const next = rec.attempts[i + 1].startedAt;
        return {
          attempt: i + 1,
          at: end ?? tries[i]?.at,
          message: a.error?.message ?? tries[i]?.message,
          code: a.error?.code ?? tries[i]?.code,
          wait: tries[i]?.wait ?? (end != null && next ? Math.max(0, Date.parse(next) - end) : undefined),
        };
      });
      return {
        nodeId,
        status: statusOf(rec),
        at: startOf(rec) ?? events[0]?.at,
        ms: durationOf(rec),
        message: rec.status === 'failed' ? failed?.message : rec.warning,
        code: rec.status === 'failed' ? failed?.code : undefined,
        retries: Math.max(0, rec.attempts.length - 1),
        items: rec.iterations ? rec.iterations.length : undefined,
        record: rec,
        retryLines,
        // The setting at fault, as the runtime names it (TST-09).
        field: lastErr?.field ?? runErr?.field ?? field,
      };
    }
    return {
      nodeId,
      status: FROM_EVENT[last?.status ?? 'started'] ?? 'running',
      at: events[0]?.at,
      message: last?.message,
      code: last?.code,
      retries: tries.length,
      retryLines: tries.map((e, i) => ({ attempt: i + 1, at: e.at, message: e.message, code: e.code, wait: e.wait })),
      field,
    };
  });
}

function runBadge(run: TestRunState, record: RunRecord | null): [string, string, string] {
  if (run.running) return ['run.status.running', 'Running', 'kw-info'];
  if (run.error && !record) return ['run.status.failed', 'Failed', 'kw-danger'];
  if (!record) return ['run.idle', 'Idle', ''];
  switch (record.status) {
    case 'failed':
    case 'timed_out':
      return ['run.status.failed', 'Failed', 'kw-danger'];
    case 'filtered':
      return ['run.status.filtered', 'Filtered', ''];
    case 'waiting':
    case 'paused':
      return ['run.status.waiting', 'Waiting', 'kw-warning'];
    case 'cancelled':
      return ['st.cancelled', 'Cancelled', ''];
    default:
      return Object.values(record.steps).some((s) => s.warning) ? ['run.status.warn', 'Passed with warnings', 'kw-warning'] : ['run.status.passed', 'Passed', 'kw-success'];
  }
}

export function RunPanel() {
  const { t, ui, actions, uid, props, manifestOf, store } = useBuilder();
  const open = useUi((s) => s.runPanelOpen);
  const run = useUi((s) => s.run);
  const outcomes = useUi((s) => s.outcomes);
  const testMode = useUi((s) => s.testMode);
  const def = useEditor((s) => s.definition);
  const record = run.record;
  // Errors by their code once their strings load (EMB-21); they join the locale's catalogue, so `t` stays the same and the settings form keeps its state.
  useStrings(loadErrorStrings, t.locale, (e) => actions.report('chunk', e, 'errors'));
  const waits = outcomeSteps(def, manifestOf);
  const chosen = waits.filter((w) => outcomes[w.node.id]).length;
  const nodeName = (id: string) => def.nodes.find((n) => n.id === id)?.name ?? id;

  const rows = logRows(run);
  const [badgeKey, badgeEn, badgeTone] = runBadge(run, record);
  const mode = record?.testMode ?? run.mode ?? testMode;
  const shown = run.running || record || run.error;
  const ms = record?.startedAt && record.endedAt ? Date.parse(record.endedAt) - Date.parse(record.startedAt) : null;
  const label = props.sampleLabel ?? t('run.sample');

  const meta: string[] = [];
  if (run.only) meta.push(t('run.only', { name: nodeName(run.only) }, 'Up to “{name}”'));
  if (record && !run.running) {
    if (ms != null) meta.push(fmtMs(ms));
    meta.push(plural(t, 'run.steps', rows.length, '{n} step', '{n} steps'));
  } else if (!run.running) meta.push(t('run.payload', { label }));

  const portLabel = (row: LogRow) => {
    const n = def.nodes.find((x) => x.id === row.nodeId);
    const m = n && manifestOf(n.type);
    if (!m || !row.record?.port) return null;
    const ports = portsOf(m, n.settings);
    if (ports.length < 2) return null;
    const p = ports.find((x) => x.id === row.record!.port);
    return p ? t('run.took', { port: t(`port.${n.type}.${p.id}`, null, t(`port.${p.id}`, null, p.label ?? p.id)) }, 'Took {port}') : null;
  };

  const message = (row: LogRow) => {
    if (row.status === 'skipped') return row.record?.skipReason === 'disabled' ? t('node.disabled') : t('node.skipped');
    if (row.status === 'waiting') return t('node.waiting');
    if (row.status === 'running') return t('run.running');
    if (row.message) return errorText(t, row).text;
    if (row.record?.pinned) return t('run.pinned');
    return portLabel(row) ?? '';
  };

  const runError = run.error ? errorText(t, { code: run.errorCode, message: run.error }).text : record?.error && !record.error.nodeId ? errorText(t, record.error).text : null;

  return (
    <section className={`kwwb-run${open ? ' is-open' : ''}`} aria-label={t('run.panel')} aria-busy={run.running}>
      <div className="kwwb-run-head">
        <button type="button" className="kwwb-run-toggle" aria-expanded={open} aria-controls={`${uid}-log`} onClick={() => ui.set((s) => ({ runPanelOpen: !s.runPanelOpen }))}>
          <Icon name="chev-up" className="kw-i-sm" />
          <b>{t('run.panel')}</b>
        </button>
        <span className="kwwb-run-status" data-role="run-status">
          <span className={`kw-badge kw-dot${badgeTone ? ` ${badgeTone}` : ''}`}>{t(badgeKey, null, badgeEn)}</span>
          {shown ? <span className={`kw-badge${mode === 'live' ? ' kw-spark' : ''}`}>{mode === 'live' ? t('run.liveTag') : t('run.simulated')}</span> : null}
        </span>
        <span className="kwwb-run-meta">
          {meta.join(' · ')}
          {record && !run.running ? (
            <>
              {' · '}
              <code>{record.id}</code>
            </>
          ) : null}
        </span>
        {!run.running && record?.status === 'paused' && run.pausedAt ? (
          <span className="kwwb-run-paused" role="status">
            {t('bp.pausedAt', { name: nodeName(run.pausedAt) }, 'Paused before “{name}”')}
            <button type="button" className="kw-btn kw-btn-sm kw-btn-primary" onClick={() => void actions.continueTestRun()}>
              <Icon name="play" className="kw-i-sm" />
              <span>{t('bp.continue')}</span>
            </button>
            <button type="button" className="kw-btn kw-btn-sm" onClick={() => void actions.continueTestRun(true)}>
              <Icon name="stop" className="kw-i-sm" />
              <span>{t('bp.stop')}</span>
            </button>
          </span>
        ) : null}
        {run.running ? (
          <button type="button" className="kw-btn kw-btn-sm" onClick={() => actions.cancelTestRun()}>
            <Icon name="stop" className="kw-i-sm" />
            <span>{t('shared.cancel')}</span>
          </button>
        ) : null}
        {waits.length ? (
          <button type="button" className="kw-btn kw-btn-ghost kw-btn-sm" data-act="outcomes" aria-haspopup="dialog" onClick={() => ui.set({ overlay: { kind: 'outcomes' } })}>
            <Icon name="shuffle" className="kw-i-sm" />
            <span>{chosen ? `${t('run.outcomes')} · ${chosen}` : t('run.outcomes')}</span>
          </button>
        ) : null}
        <button type="button" className="kw-btn kw-btn-ghost kw-btn-sm" data-act="payload" aria-haspopup="dialog" aria-label={t('run.input')} onClick={() => ui.set({ overlay: { kind: 'testInput' } })}>
          <Icon name="braces" className="kw-i-sm" />
          <span>{t('run.input')}</span>
        </button>
      </div>
      <div className="kwwb-log" id={`${uid}-log`} role="log" aria-label={t('run.log')} hidden={!open || undefined}>
        {!rows.length && !runError ? <div className="kwwb-log-empty">{run.running ? t('run.inProgress') : t('run.empty')}</div> : null}
        {rows.map((row) => {
          const name = nodeName(row.nodeId);
          const extra: string[] = [];
          if (row.items != null) extra.push(plural(t, 'run.items', row.items, '{n} item', '{n} items'));
          if (row.retries) extra.push(t.n('opt.n', row.retries));
          const msg = message(row);
          return (
            <Fragment key={row.nodeId}>
              <div className={`kwwb-line is-${row.status}`} data-step={row.nodeId} onClick={() => actions.select(row.nodeId, { reveal: true })}>
                <time>{row.at ? clock(row.at) : ''}</time>
                <span className="kwwb-line-ico" aria-hidden="true">
                  <Icon name={ICONS[row.status]} className="kw-i-sm" />
                </span>
                <button
                  type="button"
                  className="kwwb-line-name"
                  style={{ border: 0, background: 'transparent', padding: 0, color: 'inherit', font: 'inherit', fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}
                  aria-label={`${name}: ${t(`st.${row.status}`, null, row.status)}${msg ? ` — ${msg}` : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    actions.select(row.nodeId, { reveal: true });
                  }}
                >
                  {name}
                </button>
                <span className="kwwb-line-msg" title={row.code && row.message ? row.message : msg}>
                  {msg}
                </span>
                <span className="kwwb-line-ms">
                  {extra.length ? <span>{extra.join(' · ')}</span> : null}
                  {row.ms != null ? <span>{fmtMs(row.ms)}</span> : null}
                  {row.status === 'error' ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        // To the field to fix: the error's, else that of the step's first problem with one (TST-09).
                        actions.showField(row.nodeId, row.field ?? store.getState().issues.find((i) => i.nodeId === row.nodeId && i.field)?.field);
                      }}
                      aria-label={`${t('run.fix')}: ${name}`}
                    >
                      {t('run.fix')}
                    </button>
                  ) : null}
                </span>
              </div>
              {row.retryLines?.map((r) => (
                <div key={r.attempt} className="kwwb-line is-warning is-attempt" data-attempt={r.attempt}>
                  <time>{r.at ? clock(r.at) : ''}</time>
                  <span className="kwwb-line-ico" aria-hidden="true">
                    <Icon name="retry" className="kw-i-sm" />
                  </span>
                  <span className="kwwb-line-name">{t('ins.attempt', { n: r.attempt })}</span>
                  <span className="kwwb-line-msg" title={r.message}>
                    {r.message ? errorText(t, r).text : null}
                  </span>
                  <span className="kwwb-line-ms">{r.wait != null ? t('ins.retryIn', { s: fmtMs(r.wait) }, 'retried after {s}') : null}</span>
                </div>
              ))}
            </Fragment>
          );
        })}
        {runError ? (
          <div className="kwwb-line is-failed">
            <time />
            <span className="kwwb-line-ico" aria-hidden="true">
              <Icon name="x-circle" className="kw-i-sm" />
            </span>
            <span className="kwwb-line-name">{t('run.panel')}</span>
            <span className="kwwb-line-msg" title={run.error ?? record?.error?.message ?? runError}>
              {runError}
            </span>
            <span className="kwwb-line-ms" />
          </div>
        ) : null}
      </div>
    </section>
  );
}
