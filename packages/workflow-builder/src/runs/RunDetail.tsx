/**
 * The inspector's side panel: Step (the selected step's status, attempts,
 * items, input and output), Timeline (what happened, in order) and Run (the
 * run's facts, input, output and error). Inside the run's builder context.
 */
import type { ModelAdapter } from '../ai/types';
import type { HostContext } from '../builder/types';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { portsOf, type RunEvent, type RunRecord, type WaitRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { rowStep } from '../ui/dir';
import { Icon } from '../ui/Icon';
import { colorOf } from '../builder/steps';
import { useBuilder, useEditor } from '../builder/context';
import { fmtMs, maskPaths, modeLabel, pendingWaits, runDuration, sensitivePaths, versionLabel } from './format';
import { stepDuration, stepInput, timelineFromEvents, timelineFromRecord, type TimelineEntry } from './detail';
import { ErrorText, StatusBadge, Time } from './parts';
import type { RunInspectorProps } from './types';

/** Explaining a failure loads when a failed run is shown with a model. */
const Explain = lazy(() => import('./Explain'));

/** The Explain button and its answer, for a failed run when the host gave a model. */
function ExplainFailure({ record, definition, model, onPick }: { record: RunRecord; definition: WorkflowDefinition; model?: ModelAdapter; onPick: (stepId: string) => void }) {
  if (!model || record.status !== 'failed') return null;
  return (
    <Suspense fallback={null}>
      <Explain record={record} definition={definition} model={model} onPick={onPick} />
    </Suspense>
  );
}

/** A JSON block: an input or an output. */
export function Json({ value, label }: { value: unknown; label?: string }) {
  let text: string;
  try {
    text = value === undefined ? 'undefined' : (JSON.stringify(value, null, 2) ?? String(value));
  } catch {
    text = String(value);
  }
  return (
    <pre className="kw-code kwwb-json" aria-label={label} tabIndex={0}>
      <code>{text}</code>
    </pre>
  );
}

export type DetailTab = 'step' | 'timeline' | 'run';

export interface RunDetailProps {
  record: RunRecord;
  events?: RunEvent[];
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  sensitive?: string[];
  /** Live updates are on and the run isn't over. */
  live: boolean;
  onUseInput?: () => void;
  onOpenRun?: (runId: string) => void;
  /** Selects a step the person picked here (calls the host's onSelect). */
  onPick: (stepId: string) => void;
  /** The host's model, to explain a failure. */
  model?: ModelAdapter;
  /** Closes the panel when it is a sheet (narrow layouts). */
  onClose?: () => void;
  /** The host's loader for outputs stored by reference. */
  loadOutput?: RunInspectorProps['loadOutput'];
  /** The host's tenant and user, passed on to `loadOutput`. */
  context?: HostContext;
}

/** An output stored by reference, as far as it has loaded. */
type StoredOutput = { state: 'loading' } | { state: 'error' } | { state: 'done'; value: unknown };
const outputKey = (runId: string, stepId: string, ref: string) => `${runId}\n${stepId}\n${ref}`;

const TABS: DetailTab[] = ['step', 'timeline', 'run'];

export function RunDetail(p: RunDetailProps) {
  const { t, uid, actions } = useBuilder();
  const definition = useEditor((s) => s.definition);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const labels: Record<DetailTab, string> = { step: t('ins.step'), timeline: t('ins.timeline'), run: t('ins.run') };
  const r = p.record;

  // Kept here, not in the Step tab, so a loaded output survives switching tabs and steps.
  const [outputs, setOutputs] = useState<Record<string, StoredOutput>>({});
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const loadOutput = (stepId: string, ref: string) => {
    const fn = p.loadOutput;
    if (!fn) return;
    const key = outputKey(r.id, stepId, ref);
    const set = (v: StoredOutput) => mounted.current && setOutputs((o) => ({ ...o, [key]: v }));
    set({ state: 'loading' });
    let pending: Promise<unknown>;
    try {
      pending = Promise.resolve(fn({ runId: r.id, stepId, ref, context: p.context }));
    } catch (e) {
      pending = Promise.reject(e);
    }
    pending.then(
      (value) => set({ state: 'done', value }),
      (e) => {
        actions.report('loadOutput', e);
        set({ state: 'error' });
      }
    );
  };

  const onTabKey = (e: KeyboardEvent) => {
    const i = TABS.indexOf(p.tab);
    const step = rowStep(e);
    const next = step ? (i + step + TABS.length) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    p.onTab(TABS[next]);
    tabRefs.current[next]?.focus();
  };

  return (
    <>
      <div className="kwwb-insp-head">
        <div className="kwwb-insp-id">
          <span className="kwwb-insp-tile" aria-hidden="true">
            <Icon name="activity" />
          </span>
          <div className="kwwb-insp-title">
            <b>{definition.name || r.workflowId}</b>
            <span className="kwwb-insp-type">
              <code>{r.id}</code> · {versionLabel(r, t)}
            </span>
          </div>
          {p.onClose ? (
            <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm kwwb-only-narrow" onClick={p.onClose} aria-label={t('shared.close')}>
              <Icon name="x" className="kw-i-sm" />
            </button>
          ) : null}
        </div>
        <div className="kw-tabs kwwb-tabs" role="tablist" aria-label={t('ins.run')} onKeyDown={onTabKey}>
          {TABS.map((k, i) => (
            <button
              key={k}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              className="kw-tab"
              role="tab"
              id={`${uid}-itab-${k}`}
              aria-controls={`${uid}-ipanel`}
              aria-selected={p.tab === k}
              tabIndex={p.tab === k ? 0 : -1}
              onClick={() => p.onTab(k)}
            >
              {labels[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="kwwb-insp-body" id={`${uid}-ipanel`} role="tabpanel" aria-labelledby={`${uid}-itab-${p.tab}`} tabIndex={0}>
        {p.tab === 'step' ? (
          <StepTab {...p} definition={definition} outputs={outputs} onLoadOutput={loadOutput} />
        ) : p.tab === 'timeline' ? (
          <TimelineTab {...p} definition={definition} />
        ) : (
          <RunTab {...p} definition={definition} />
        )}
      </div>
    </>
  );
}

type TabProps = RunDetailProps & { definition: WorkflowDefinition };

/* ------------------------------------ Step ------------------------------------ */

type StepTabProps = TabProps & { outputs: Record<string, StoredOutput>; onLoadOutput: (stepId: string, ref: string) => void };

function StepTab({ record: r, definition, sensitive, onPick, onOpenRun, model, loadOutput, outputs, onLoadOutput }: StepTabProps) {
  const { t, manifestOf } = useBuilder();
  const id = useEditor((s) => s.selection[0] ?? null);
  const node = id ? definition.nodes.find((n) => n.id === id) : undefined;
  const sens = useMemo(() => sensitivePaths(definition, r.trigger?.nodeId, sensitive), [definition, r.trigger?.nodeId, sensitive]);
  const masked = t('ins.masked');

  if (!id || !node) {
    return (
      <>
        {pendingWaits(r).map((w) => (
          <WaitCard key={w.id} wait={w} definition={definition} onPick={onPick} />
        ))}
        <ExplainFailure record={r} definition={definition} model={model} onPick={onPick} />
        <div className="kwwb-insp-empty">
          <div className="kwwb-empty-ico">
            <Icon name="workflow" className="kw-i-lg" />
          </div>
          <p>{t('ins.selectStep')}</p>
        </div>
      </>
    );
  }

  const m = manifestOf(node.type);
  const s = r.steps[id];
  const status: string = s?.status ?? 'pending';
  const ms = s ? stepDuration(s) : null;
  const lastError = s ? [...s.attempts].reverse().find((a) => a.error)?.error : undefined;
  const input = s ? maskPaths(stepInput(definition, r, id), sens, masked) : null;
  // A loaded output is masked exactly as a stored one; the runtime redacted its secrets before storing it (INS-02).
  const stored = s?.outputRef ? outputs[outputKey(r.id, id, s.outputRef)] : undefined;
  const raw = s && s.output !== undefined ? s.output : stored?.state === 'done' ? stored.value : undefined;
  const output = raw !== undefined ? maskPaths({ [id]: raw }, sens, masked)[id] : undefined;
  const showAttempts = !!s && (s.attempts.length > 1 || s.attempts.some((a) => a.error));

  return (
    <>
      <div className="kwwb-sd-head">
        <span className="kwwb-insp-tile" style={{ ['--c' as string]: colorOf(m) }} aria-hidden="true">
          <Icon name={m?.icon ?? 'zap'} />
        </span>
        <div>
          <b>{node.name ?? m?.label ?? node.id}</b>
          <small>
            {t(`step.${node.type}`, null, m?.label ?? node.type)} · <code>{node.id}</code>
          </small>
        </div>
        <StatusBadge status={status} t={t} />
      </div>
      {s && (s.warning || (ms != null && status !== 'waiting')) ? (
        <p className="kwwb-sd-msg">{[s.warning, ms != null && status !== 'waiting' ? fmtMs(ms) : null].filter(Boolean).join(' · ')}</p>
      ) : null}
      {s?.childRunId ? (
        <p className="kwwb-sd-msg">
          {t('ins.childRun')}{' '}
          {onOpenRun ? (
            <button type="button" className="kwwb-linkbtn" onClick={() => onOpenRun(s.childRunId!)}>
              <code>{s.childRunId}</code>
            </button>
          ) : (
            <code>{s.childRunId}</code>
          )}
        </p>
      ) : null}
      {pendingWaits(r)
        .filter((w) => w.nodeId === id)
        .map((w) => (
          <WaitCard key={w.id} wait={w} definition={definition} onPick={onPick} />
        ))}
      {status === 'pending' ? <p className="kwwb-desc">{t('ins.pendingText')}</p> : null}
      {status === 'skipped' ? (
        <p className="kwwb-desc">
          {s?.skipReason === 'disabled'
            ? t('ins.skipDisabled')
            : s?.skipReason === 'branch'
              ? t('ins.skipBranch')
              : t('ins.notRun')}
        </p>
      ) : null}
      {status === 'failed' ? (
        <div className="kwwb-sd-err" role="alert">
          <Icon name="x-circle" className="kw-i-sm" />
          <span>
            <b>{t('ins.error')}</b>
            <ErrorText t={t} error={lastError ?? (r.error?.nodeId === id ? r.error : null)} details />
          </span>
        </div>
      ) : null}
      {status === 'failed' ? <ExplainFailure record={r} definition={definition} model={model} onPick={onPick} /> : null}
      {s?.pinned ? (
        <p className="kwwb-io-note is-pin">
          <Icon name="flag" className="kw-i-sm" />
          {t('io.pinned')}
        </p>
      ) : null}
      {showAttempts ? (
        <div className="kwwb-sec">
          <div className="kwwb-sec-title">
            {t('ins.attempts')} <span>{s.attempts.length}</span>
          </div>
          <ol className="kwwb-attempts">
            {s.attempts.map((a, i) => {
              const next = s.attempts[i + 1];
              const final = !next && status === 'failed';
              const wait = next && a.endedAt ? Date.parse(next.startedAt) - Date.parse(a.endedAt) : null;
              const took = a.endedAt ? Date.parse(a.endedAt) - Date.parse(a.startedAt) : null;
              return (
                <li key={i} className={final ? 'is-final' : undefined}>
                  <b>{t('ins.attempt', { n: i + 1 })}</b>
                  {a.error ? <ErrorText t={t} error={a.error} /> : <span>{t('st.succeeded')}</span>}
                  <em>{final ? t('ins.final') : wait != null && a.error ? t('ins.retryIn', { s: fmtMs(Math.max(0, wait)) }) : took != null ? fmtMs(took) : ''}</em>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
      {s?.iterations?.length ? (
        <div className="kwwb-sec">
          <div className="kwwb-sec-title">
            {t('ins.items')} <span>{s.iterations.length}</span>
          </div>
          <ol className="kwwb-attempts">
            {s.iterations.map((it) => (
              <li key={it.index}>
                <b>#{it.index + 1}</b>
                <StatusBadge status={it.status} t={t} />
                <em />
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      {input ? (
        <div className="kwwb-sec">
          <div className="kwwb-sec-title">{t('io.input')}</div>
          <Json value={input} label={t('io.input')} />
        </div>
      ) : null}
      {output !== undefined ? (
        <div className="kwwb-sec">
          <div className="kwwb-sec-title">
            {t('io.output')} <span>{t('io.as', { path: `{{${id}.…}}` })}</span>
          </div>
          <Json value={output} label={t('io.output')} />
        </div>
      ) : s?.outputRef && loadOutput ? (
        <div className="kwwb-sec">
          <div className="kwwb-sec-title">{t('io.output')}</div>
          {stored?.state === 'loading' ? (
            <p className="kwwb-desc kwwb-output-load" role="status">
              <Icon name="loader" className="kw-i-sm kw-spin" />
              {t('ins.loadingOutput')}
            </p>
          ) : stored?.state === 'error' ? (
            <div className="kwwb-sd-err" role="alert">
              <Icon name="alert" className="kw-i-sm" />
              <span>
                {t('ins.outputFailed')}{' '}
                <button type="button" className="kwwb-linkbtn" onClick={() => onLoadOutput(id, s.outputRef!)}>
                  {t('rl.retry')}
                </button>
              </span>
            </div>
          ) : (
            <>
              <p className="kwwb-desc">{t('ins.outputRef')}</p>
              <button type="button" className="kw-btn kw-btn-sm" onClick={() => onLoadOutput(id, s.outputRef!)}>
                <Icon name="download" className="kw-i-sm" />
                {t('ins.loadOutput')}
              </button>
            </>
          )}
        </div>
      ) : s?.outputRef ? (
        <p className="kwwb-desc">{t('ins.outputRef')}</p>
      ) : null}
    </>
  );
}

function WaitCard({ wait: w, definition, onPick }: { wait: WaitRecord; definition: WorkflowDefinition; onPick: (id: string) => void }) {
  const { t, manifestOf } = useBuilder();
  const node = definition.nodes.find((n) => n.id === w.nodeId);
  const m = node ? manifestOf(node.type) : undefined;
  const what =
    w.kind === 'approval'
      ? t('ins.waitFor', { who: w.approver || '—' })
      : w.kind === 'event'
        ? t('ins.waitEvent', { event: w.event?.type ?? String(node?.settings?.event ?? '') })
        : w.kind === 'callback'
          ? t('ins.waitCallback')
          : t('ins.waitDelay');
  const next = w.timeoutPort ? definition.edges.find((e) => e.from === w.nodeId && (e.port ?? 'out') === w.timeoutPort) : undefined;
  const nextName = next ? definition.nodes.find((n) => n.id === next.to)?.name ?? next.to : null;
  const portLabel = w.timeoutPort ? t(`port.${w.timeoutPort}`, null, (m && node ? portsOf(m, node.settings).find((o) => o.id === w.timeoutPort)?.label : undefined) ?? w.timeoutPort) : '';
  return (
    <div className="kwwb-waitcard" role="status">
      <Icon name="hourglass" />
      <div>
        <b>{what}</b>
        <p>
          {node ? (
            <button type="button" className="kwwb-linkbtn" onClick={() => onPick(node.id)}>
              {node.name ?? node.id}
            </button>
          ) : null}{' '}
          · <Time iso={w.since} t={t} rel />
        </p>
        {w.message ? <p>{w.message}</p> : null}
        {w.approvers ? (
          <p>
            {t('ins.votes', {
              yes: (w.votes ?? []).filter((v) => v.decision === 'approved').length,
              needed: w.rule?.kind === 'all' ? w.approvers.length : w.rule?.kind === 'count' ? Math.min(w.rule.required ?? 1, w.approvers.length) : 1,
              who: w.approvers.join(', '),
            })}
            {w.escalatedTo ? ` · ${t('ins.escalated', { who: w.escalatedTo })}` : ''}
          </p>
        ) : null}
        {w.resumeAt ? (
          <p>
            {t('ins.resumes', { when: '' })}
            <Time iso={w.resumeAt} t={t} />
          </p>
        ) : null}
        {w.deadline ? (
          <p>
            {t('ins.deadline', { when: '' })}
            <Time iso={w.deadline} t={t} />
          </p>
        ) : null}
        {w.timeoutPort ? <p>{t('ins.onTimeout', { port: portLabel, next: nextName ? `“${nextName}”` : t('ins.endsHere') })}</p> : null}
      </div>
    </div>
  );
}

/* ---------------------------------- Timeline ---------------------------------- */

const TL_ICON: Record<string, string> = {
  'run.queued': 'clock',
  'run.started': 'play',
  'run.resumed': 'play',
  'run.paused': 'pause',
  'run.held': 'pause',
  'run.waiting': 'hourglass',
  'run.succeeded': 'flag',
  'run.filtered': 'filter',
  'run.cancelled': 'stop',
  'step.started': 'play',
  'step.succeeded': 'check-circle',
  'step.skipped': 'minus',
  'step.waiting': 'hourglass',
  'loop.item': 'repeat',
  'flow.throttled': 'pause',
  'flow.debounced': 'filter',
  'flow.batched': 'layers',
  'branch.started': 'split',
  'branch.ended': 'merge',
  'approval.requested': 'user-check',
  'approval.voted': 'user-check',
  'approval.reminded': 'clock',
  'approval.escalated': 'alert',
  'approval.decided': 'user-check',
  'schedule.fired': 'calendar-clock',
};

function TimelineTab({ record, events, definition, live, onPick }: TabProps) {
  const { t, actions } = useBuilder();
  const entries: TimelineEntry[] = useMemo(() => (events?.length ? timelineFromEvents(events) : timelineFromRecord(definition, record)), [events, definition, record]);
  const names = useMemo(() => new Map(definition.nodes.map((n) => [n.id, n.name ?? n.id])), [definition]);
  const copy = (e: TimelineEntry) => {
    try {
      void navigator.clipboard?.writeText(JSON.stringify(e.raw, null, 2)).catch(() => undefined);
      actions.announce(t('ins.copied'));
    } catch {
      // The clipboard is optional.
    }
  };
  return (
    <>
      {live ? (
        <p className="kwwb-io-note is-live">
          <Icon name="activity" className="kw-i-sm" />
          {t('ins.live')}
        </p>
      ) : null}
      <ol className="kwwb-timeline" aria-label={t('ins.timeline')}>
        {entries.map((e, i) => {
          const step = e.type.startsWith('run.') ? null : (e.nodeId ?? null);
          const name = step ? (names.get(step) ?? step) : t('ins.run');
          const label = e.type === 'step.started' ? t('tl.start') : t(`tl.${e.type}`, null, e.type);
          const icon = e.tone === 'bad' ? 'x-circle' : e.tone === 'warn' ? (e.type === 'step.failed' ? 'retry' : 'alert') : (TL_ICON[e.type] ?? 'info');
          return (
            <li key={i} className={`kwwb-tl-ev${e.tone === 'bad' ? ' is-bad' : e.tone === 'warn' ? ' is-warn' : ''}`}>
              <span className="kwwb-tl-ico">
                <Icon name={icon} className="kw-i-sm" />
              </span>
              <div>
                <div className="kwwb-tl-top">
                  <b>
                    {step && names.has(step) ? (
                      <button type="button" className="kwwb-linkbtn" onClick={() => onPick(step)}>
                        {name}
                      </button>
                    ) : (
                      name
                    )}
                  </b>
                  <Time iso={e.at} t={t} />
                </div>
                <p>
                  {label}
                  {e.message ? ': ' : null}
                  {e.message && e.code ? <ErrorText t={t} error={e} details /> : e.message}
                </p>
              </div>
              <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" onClick={() => copy(e)} aria-label={t('ins.copy')} title={t('ins.copy')}>
                <Icon name="copy" className="kw-i-sm" />
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/* ------------------------------------ Run ------------------------------------ */

function RunTab({ record: r, definition, sensitive, onUseInput, onOpenRun, onPick, model }: TabProps) {
  const { t, manifestOf } = useBuilder();
  const sens = useMemo(() => sensitivePaths(definition, r.trigger?.nodeId, sensitive), [definition, r.trigger?.nodeId, sensitive]);
  const masked = t('ins.masked');
  const trig = r.trigger ? manifestOf(r.trigger.type) : undefined;
  const ms = runDuration(r);
  const runLink = (id: string) =>
    onOpenRun ? (
      <button type="button" className="kwwb-linkbtn" onClick={() => onOpenRun(id)}>
        <code>{id}</code>
      </button>
    ) : (
      <code>{id}</code>
    );
  const key = r.trigger?.nodeId ?? 'input';
  const input = maskPaths({ [key]: r.input }, sens, masked)[key];
  const failedName = r.error?.nodeId ? definition.nodes.find((n) => n.id === r.error!.nodeId)?.name ?? r.error.nodeId : null;

  const rows: Array<[string, React.ReactNode]> = [
    [t('ins.id'), <code key="id">{r.id}</code>],
    [t('ins.versionL'), <span key="v" className="kw-badge kw-flow">{versionLabel(r, t)}</span>],
    [t('ins.mode'), modeLabel(r, t)],
    [t('ins.trigger'), r.trigger ? t(`step.${r.trigger.type}`, null, trig?.label ?? r.trigger.type) : '—'],
    [t('ins.started'), <Time key="s" iso={r.startedAt ?? r.queuedAt} t={t} />],
    [t('ins.ended'), <Time key="e" iso={r.endedAt} t={t} />],
    [t('ins.duration'), ms != null ? fmtMs(ms) : '—'],
    [t('ins.active'), fmtMs(r.activeMs ?? 0)],
  ];
  if (r.idempotencyKey) rows.push([t('ins.idem'), <code key="k">{r.idempotencyKey}</code>]);
  if (r.replayOf) rows.push([t('ins.replayOf'), runLink(r.replayOf)]);
  if (r.errorPathOf) rows.push([t('ins.errorPathOf'), runLink(r.errorPathOf)]);
  if (r.parent) rows.push([t('ins.parentRun'), runLink(r.parent.runId)]);
  if (r.rerunOf) rows.push([t('ins.rerunOf', { v: r.rerunOf.version ?? '—' }), runLink(r.rerunOf.runId)]);
  if (r.migratedFrom?.length) rows.push([t('ins.migrated'), r.migratedFrom.map((m) => `v${m.version ?? '—'}`).join(', ')]);

  return (
    <>
      <div className="kwwb-kvs">
        {rows.map(([k, v]) => (
          <div key={k} className="kwwb-kv">
            <span>{k}</span>
            <span>{v}</span>
          </div>
        ))}
      </div>
      {pendingWaits(r).map((w) => (
        <WaitCard key={w.id} wait={w} definition={definition} onPick={onPick} />
      ))}
      {r.error ? (
        <div className="kwwb-sd-err" role="alert">
          <Icon name="x-circle" className="kw-i-sm" />
          <span>
            <b>{t('ins.error')}</b>
            <ErrorText t={t} error={r.error} details />{' '}
            {r.error.nodeId && failedName ? (
              <button type="button" className="kwwb-linkbtn" onClick={() => onPick(r.error!.nodeId!)}>
                {t('ins.showStep', { name: failedName })}
              </button>
            ) : null}
          </span>
        </div>
      ) : null}
      <ExplainFailure record={r} definition={definition} model={model} onPick={onPick} />
      <div className="kwwb-sec">
        <div className="kwwb-sec-title">{t('ins.input')}</div>
        <Json value={input ?? {}} label={t('ins.input')} />
        {onUseInput ? (
          <button type="button" className="kw-btn kw-btn-sm kwwb-sec-act" onClick={onUseInput}>
            <Icon name="braces" className="kw-i-sm" />
            {t('ins.useInput')}
          </button>
        ) : null}
      </div>
      {r.output !== undefined ? (
        <div className="kwwb-sec">
          <div className="kwwb-sec-title">{t('ins.output')}</div>
          <Json value={r.output} label={t('ins.output')} />
        </div>
      ) : null}
    </>
  );
}
