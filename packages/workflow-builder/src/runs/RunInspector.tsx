/**
 * `<RunInspector>`: one run on the canvas of the version it started on, with
 * the path it took, each step's status and timing, the run's actions (retry,
 * cancel, pause, resume, approve or reject, each only with the permission and
 * the host's callback) and a side panel with Step, Timeline and Run tabs
 *. Live updates come from the host's `subscribe`.
 */
import { Later, later } from '../builder/lazy';
import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useSize } from '../ui/layout';
import { ReactFlowProvider } from '@xyflow/react';
import { runExport, type RunRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { dirOf, errorText, loadErrorStrings, makeTranslate } from '../i18n';
import { useStrings } from '../i18n/useStrings';
import { useLicense, LicenseWatermark } from '../license';
import { Icon } from '../ui/Icon';
import { useBuilder, useEditor, useUi } from '../builder/context';
import { ZoomControls } from '../builder/ZoomControls';
import { useToolbarFit } from '../builder/toolbarFit';
import { Canvas } from '../builder/canvas/Canvas';
import { Guard } from '../builder/Guard';
import { allowedActions, approvalToDecide, contextKey, fmtMs, isFinal, maskPaths, modeLabel, pendingWaits, runDuration, sensitivePaths, versionLabel, type RunActionId } from './format';
import { RunContextProvider, useRunContext } from './RunCanvas';
import type { DetailTab, RunDetailProps } from './RunDetail';
import { NoAccess, StatusBadge, Time } from './parts';
import type { RunActionResult, RunInspectorHandle, RunInspectorProps } from './types';

// Opened only to skip a step or decide an approval, so they load then (G-37: room up front).
const SkipDialog = later(() => import('./SkipDialog').then((m) => m.SkipDialog));
const DecisionDialog = later(() => import('./DecisionDialog').then((m) => m.DecisionDialog));
// The side panel draws beside the canvas, so it loads with it rather than up front (G-37).
const RunDetail = later(() => import('./RunDetail').then((m) => m.RunDetail));

const nothing = () => undefined;
const never = () => nothing;
/** False on a server and while hydrating, so both draw the same placeholder; then true. */
const useHydrated = () => useSyncExternalStore(never, () => true, () => false);

const ACTION_ICON: Record<RunActionId, string> = { retry: 'retry', rerun: 'refresh', skip: 'arrow-right', approve: 'check', reject: 'x', pause: 'pause', resume: 'play', cancel: 'stop' };
const ACTION_KEY: Record<RunActionId, string> = { retry: 'ins.retry', rerun: 'ins.rerun', skip: 'ins.skip', approve: 'ins.approve', reject: 'ins.reject', pause: 'ins.pause', resume: 'ins.resume', cancel: 'ins.cancel' };
const PRIMARY = new Set<RunActionId>(['retry', 'approve', 'resume']);

const isRecord = (v: unknown): v is RunRecord => !!v && typeof v === 'object' && typeof (v as RunRecord).id === 'string' && typeof (v as RunRecord).status === 'string';

/**
 * Shows one run on the canvas of the version it ran on, with each step's
 * status, input, output and timings. Run actions call the host's
 * callbacks.
 */
export const RunInspector = forwardRef<RunInspectorHandle, RunInspectorProps>(function RunInspector(props, ref) {
  // Without view runs nothing of the run draws, and no host loader is called (EMB-07).
  if (props.permissions?.viewRuns === false) return <Denied {...props} handleRef={ref} />;
  return (
    <ReactFlowProvider>
      <Inspector {...props} handleRef={ref} />
    </ReactFlowProvider>
  );
});

/** The inspector without view runs: a short note, and a handle that gives nothing away. */
function Denied({ handleRef, ...props }: RunInspectorProps & { handleRef: React.ForwardedRef<RunInspectorHandle> }) {
  const t = useMemo(() => makeTranslate(props.locale ?? 'en', props.messages), [props.locale, props.messages]);
  useImperativeHandle(handleRef, () => ({ select: nothing, setRun: nothing, fit: nothing, exportRun: () => null }), []);
  const height = typeof props.height === 'number' ? `${props.height}px` : (props.height ?? '640px');
  return (
    <div
      className={`kw-root${props.className ? ` ${props.className}` : ''}`}
      dir={props.dir ?? dirOf(t.locale)}
      lang={t.locale}
      data-kw-theme={props.theme && props.theme !== 'inherit' ? props.theme : undefined}
      style={props.accent ? ({ '--kw-accent': props.accent } as React.CSSProperties) : undefined}
      data-kw-accent={props.accent ? '' : undefined}
    >
      <div className="kwwb-noaccess" data-product="flow" role="region" aria-label={t('aria.inspector')} style={{ ['--kwwb-h' as string]: height }}>
        <NoAccess t={t} className="kwwb-noaccess-msg" />
      </div>
    </div>
  );
}

function Inspector({ handleRef, ...props }: RunInspectorProps & { handleRef: React.ForwardedRef<RunInspectorHandle> }) {
  const uid = useId().replace(/:/g, '');
  const rootRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  // Run errors by their code, once their strings load (EMB-21).
  const errors = useStrings(loadErrorStrings, props.locale ?? 'en', (e) => propsRef.current.onError?.({ area: 'chunk', error: e }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useMemo(() => makeTranslate(props.locale ?? 'en', props.messages), [props.locale, props.messages, errors]);
  const dir = props.dir ?? dirOf(t.locale);
  const license = useLicense(props.licenseKey);

  // The record and definition shown: from props, then from live updates, actions and `setRun`.
  const [record, setRecord] = useState<RunRecord | null>(props.run ?? null);
  const [definition, setDefinition] = useState<unknown>(props.definition);
  const [seen, setSeen] = useState({ run: props.run, definition: props.definition });
  if (seen.run !== props.run || seen.definition !== props.definition) {
    if (seen.run !== props.run) setRecord(props.run ?? null);
    if (seen.definition !== props.definition && props.definition) setDefinition(props.definition);
    setSeen({ run: props.run, definition: props.definition });
  }

  const report = useCallback((area: string, error: unknown) => {
    const onError = propsRef.current.onError;
    if (onError) {
      try {
        onError({ area, error });
      } catch {
        // A logger that throws must not break the inspector.
      }
    } else console.error(`[KraftWizard] ${area}:`, error);
  }, []);

  const onSelect = useCallback(
    (id: string | null) => {
      const fn = propsRef.current.onSelect;
      if (!fn) return;
      try {
        fn(id);
      } catch (e) {
        report('onSelect', e);
      }
    },
    [report]
  );

  const ctx = useRunContext({
    definition: (definition ?? null) as never,
    record,
    t,
    registry: props.registry,
    onSelect,
    onError: props.onError,
    wheel: props.wheel,
    uid,
    rootRef,
    dir,
  });
  const { store, ui, actions } = ctx;

  /* ------------------------------- live updates ------------------------------- */

  const runId = record?.id ?? null;
  const hasSubscribe = typeof props.subscribe === 'function';
  const hostKey = contextKey(props.context);
  useEffect(() => {
    const subscribe = propsRef.current.subscribe;
    if (!runId || !subscribe) return;
    let active = true;
    let unsub: (() => void) | void = undefined;
    try {
      unsub = subscribe(
        runId,
        (next, def) => {
          if (!active || !isRecord(next) || next.id !== runId) return;
          setRecord(next);
          if (def) setDefinition(def);
        },
        propsRef.current.context
      );
    } catch (e) {
      report('subscribe', e);
    }
    return () => {
      active = false;
      try {
        if (typeof unsub === 'function') unsub();
      } catch (e) {
        report('subscribe', e);
      }
    };
  }, [runId, hasSubscribe, hostKey, report]);

  /* --------------------------------- selection -------------------------------- */

  const [tab, setTab] = useState<DetailTab>('step');
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    if (props.stepId === undefined) return;
    store.select(props.stepId ? [props.stepId] : []);
    if (props.stepId) setTab('step');
  }, [props.stepId, store]);

  // A step picked on the canvas shows on the Step tab.
  const [selected, setSelected] = useState<string | null>(store.getState().selection[0] ?? null);
  useEffect(() => {
    let prev = store.getState().selection[0];
    return store.subscribe(() => {
      const cur = store.getState().selection[0];
      if (cur !== prev && cur) {
        setTab('step');
        if (ui.get().size === 'sm') setSheet(true);
      }
      if (cur !== prev) setSelected(cur ?? null);
      prev = cur;
    });
  }, [store, ui]);

  const pick = useCallback((id: string) => actions.select(id, { reveal: true }), [actions]);

  /* ---------------------------------- actions --------------------------------- */

  const [busy, setBusy] = useState<RunActionId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** An approval with a decision form asks for the answers first. */
  const [deciding, setDeciding] = useState<'approved' | 'rejected' | null>(null);

  const [skipping, setSkipping] = useState(false);

  const runAction = async (id: RunActionId, values?: Record<string, unknown>, skip?: { output: unknown; port: string }) => {
    const p = propsRef.current;
    const rec = record;
    if (!rec || busy) return;
    if (id === 'skip' && !skip) {
      setSkipping(true);
      return;
    }
    // With parallel branches, the selected step says which approval (FLW-14).
    const approval = approvalToDecide(rec, selected);
    if ((id === 'approve' || id === 'reject') && approval?.form && !values) {
      setDeciding(id === 'approve' ? 'approved' : 'rejected');
      return;
    }
    setBusy(id);
    setError(null);
    try {
      let result: RunActionResult;
      if (id === 'approve' || id === 'reject') {
        const decision = id === 'approve' ? 'approved' : 'rejected';
        // The step only matters when several approvals wait at once; older hosts take two arguments.
        const several = pendingWaits(rec).filter((w) => w.kind === 'approval').length > 1;
        result = several ? p.onDecide?.(rec, decision, values, approval?.nodeId) : values ? p.onDecide?.(rec, decision, values) : p.onDecide?.(rec, decision);
      }
      else if (id === 'retry') result = p.onRetry?.(rec);
      else if (id === 'skip') result = p.onSkip?.(rec, skip!);
      else if (id === 'rerun') result = p.onRerun?.(rec);
      else if (id === 'cancel') result = p.onCancel?.(rec);
      else if (id === 'pause') result = p.onPause?.(rec);
      else result = p.onResume?.(rec);
      const next = await result;
      if (!mounted.current) return;
      setDeciding(null);
      setSkipping(false);
      if (isRecord(next)) setRecord(next);
      actions.announce(t(ACTION_KEY[id]));
    } catch (e) {
      report(`run:${id}`, e);
      // By its code when it has one, such as the runtime's `run.state` (EMB-21).
      if (mounted.current) setError(errorText(t, { code: String((e as { code?: unknown } | null)?.code ?? ''), message: e instanceof Error ? e.message : String(e) }).text);
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  /** The run as one redacted JSON file for a support ticket. */
  const exportFile = () => {
    if (!record) return null;
    return runExport({ run: record, events: props.events, definition: (definition as WorkflowDefinition | null) ?? null, sensitive: props.sensitive });
  };
  // The handle reads the latest record and props through this.
  const exportRef = useRef(exportFile);
  exportRef.current = exportFile;
  const download = () => {
    const out = exportFile();
    if (!out) return;
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `run-${out.run.id}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      actions.announce(t('ins.exported'));
    } catch (e) {
      report('export', e);
    }
  };

  const sendInput = () => {
    const p = propsRef.current;
    if (!record || !p.onUseInput) return;
    try {
      // Sensitive fields stay masked, as they show here; the person fills them in before running (TST-07).
      const key = record.trigger?.nodeId ?? 'input';
      const sens = sensitivePaths((definition as WorkflowDefinition | null) ?? { nodes: [] }, record.trigger?.nodeId, p.sensitive);
      p.onUseInput(maskPaths({ [key]: JSON.parse(JSON.stringify(record.input ?? {})) }, sens, t('ins.masked'))[key], record);
    } catch (e) {
      report('onUseInput', e);
    }
  };

  /* -------------------------------- the handle -------------------------------- */

  useImperativeHandle(
    handleRef,
    () => ({
      select(id) {
        store.select(id ? [id] : []);
        if (id) setTab('step');
      },
      exportRun: () => exportRef.current(),
      setRun(next, def) {
        setRecord(next);
        if (def) setDefinition(def);
      },
      fit: actions.fit,
    }),
    [store, actions]
  );

  /* ---------------------------------- layout ---------------------------------- */

  useSize(rootRef, (size) => {
    if (size !== ui.get().size) ui.set({ size });
  });

  const height = typeof props.height === 'number' ? `${props.height}px` : (props.height ?? '640px');
  const perms = { actOnRuns: true, test: true, ...props.permissions };
  const acts = allowedActions(record, props, perms.actOnRuns, selected);
  const decisionForm = approvalToDecide(record, selected)?.form;
  const skipNode = (definition as WorkflowDefinition | null)?.nodes?.find((n) => n.id === record?.error?.nodeId);
  const skipManifest = skipNode ? ctx.registry.get(skipNode.type) : undefined;
  const canUseInput = !!record && perms.test && !!props.onUseInput;
  const live = hasSubscribe && !!record && !isFinal(record.status);

  return (
    <RunContextProvider value={ctx}>
      <div
        ref={rootRef}
        className={`kw-root${props.className ? ` ${props.className}` : ''}`}
        dir={dir}
        lang={t.locale}
        data-kw-theme={props.theme && props.theme !== 'inherit' ? props.theme : undefined}
        style={props.accent ? ({ '--kw-accent': props.accent } as React.CSSProperties) : undefined}
        data-kw-accent={props.accent ? '' : undefined}
      >
        <Shell
          height={height}
          record={record}
          tab={tab}
          onTab={setTab}
          sheet={sheet}
          onSheet={setSheet}
          live={live}
          actions={acts}
          busy={busy}
          onAction={(id) => void runAction(id)}
          error={error}
          onDismissError={() => setError(null)}
          onUseInput={canUseInput ? sendInput : undefined}
          onExport={record ? download : undefined}
          onPick={pick}
          license={<LicenseWatermark status={license} label={t('shared.unlicensed')} />}
          detailProps={{ events: props.events, sensitive: props.sensitive, onOpenRun: props.onOpenRun, model: props.model, loadOutput: props.loadOutput, context: props.context }}
        />
        {skipping && skipNode && skipManifest ? (
          <Later>
            <SkipDialog
              node={skipNode}
              manifest={skipManifest}
              t={t}
              busy={!!busy}
              onCancel={() => setSkipping(false)}
              onSubmit={(output, port) => void runAction('skip', undefined, { output, port })}
            />
          </Later>
        ) : null}
        {deciding && decisionForm ? (
          <Later>
            <DecisionDialog
              form={decisionForm}
              decision={deciding}
              t={t}
              busy={!!busy}
              onCancel={() => setDeciding(null)}
              onSubmit={(values) => void runAction(deciding === 'approved' ? 'approve' : 'reject', values)}
            />
          </Later>
        ) : null}
      </div>
    </RunContextProvider>
  );
}

interface ShellProps {
  height: string;
  record: RunRecord | null;
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  sheet: boolean;
  onSheet: (open: boolean) => void;
  live: boolean;
  actions: RunActionId[];
  busy: RunActionId | null;
  onAction: (id: RunActionId) => void;
  error: string | null;
  onDismissError: () => void;
  onUseInput?: () => void;
  onExport?: () => void;
  onPick: (id: string) => void;
  license: React.ReactNode;
  detailProps: Pick<RunDetailProps, 'events' | 'sensitive' | 'onOpenRun' | 'model' | 'loadOutput' | 'context'>;
}

function Shell(p: ShellProps) {
  const { t, actions, manifestOf, store } = useBuilder();
  const size = useUi((s) => s.size);
  const announce = useUi((s) => s.announce);
  const steps = useEditor((s) => s.definition.nodes.length);
  const r = p.record;
  const narrow = size === 'sm';
  const open = narrow && p.sheet;
  const hydrated = useHydrated();
  const bar = useRef<HTMLDivElement>(null);
  useToolbarFit(bar, [r?.status, r?.id, p.actions.join(), !!p.onExport, !!p.onUseInput, t]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation();
      p.onSheet(false);
    } else if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
    else if (e.key === '!' || (e.shiftKey && e.code === 'Digit1')) actions.fit();
    // As in the editor. The toolbar's zoom buttons fold away, and this page has no … menu for them.
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (e.key === '+' || e.key === '=') actions.zoomBy(1.2);
    else if (e.key === '-' || e.key === '_') actions.zoomBy(1 / 1.2);
    else if (e.key === '0') actions.zoomTo(1);
  };

  // The canvas drops React Flow's own selection changes (it only applies moves), so a click or
  // Enter on a step selects it here. If the canvas has already selected it, nothing happens twice.
  const pickFrom = (target: EventTarget | null) => {
    const el = target as HTMLElement | null;
    if (!el?.closest || el.closest('.kwwb-node-tools, button, a, input')) return;
    const nodeEl = el.closest<HTMLElement>('.react-flow__node');
    const id = nodeEl?.getAttribute('data-id') ?? null;
    if (id) {
      if (store.getState().selection[0] !== id || store.getState().selection.length !== 1) actions.select(id);
    } else if (el.closest('.react-flow__pane') && store.getState().selection.length) actions.select(null);
  };
  const onStageKey = (e: KeyboardEvent) => {
    if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).classList?.contains('react-flow__node')) pickFrom(e.target);
  };

  const ms = r ? runDuration(r) : null;
  const trig = r?.trigger ? manifestOf(r.trigger.type) : undefined;

  return (
    <div
      className={`kwwb kwwb-inspect kwwb-readonly${open ? ' kwwb-insp-open' : ''}`}
      data-size={size}
      data-product="flow"
      data-fill={p.height === '100%' ? '' : undefined}
      role="region"
      aria-label={t('aria.inspector')}
      style={{ ['--kwwb-h' as string]: p.height }}
      onKeyDown={onKeyDown}
    >
      <div ref={bar} className="kwwb-toolbar" role="toolbar" aria-label={t('ins.run')}>
        <div className="kwwb-runhead">
          {r ? (
            <>
              <StatusBadge status={r.status} t={t} />
              <code className="kwwb-runid" title={r.id}>
                {r.id}
              </code>
              <span className="kw-badge kw-flow" title={t('ins.versionL')}>
                {versionLabel(r, t)}
              </span>
              <span className={`kw-badge${r.mode === 'test' ? ' kw-spark' : ''}`}>{modeLabel(r, t)}</span>
              {r.trigger ? (
                <span className="kwwb-runwhen kwwb-hide-sm" title={t('ins.trigger')}>
                  {t(`step.${r.trigger.type}`, null, trig?.label ?? r.trigger.type)}
                </span>
              ) : null}
              <span className="kwwb-runwhen kwwb-hide-sm">
                <Time iso={r.startedAt ?? r.queuedAt} t={t} />
                {ms != null && r.status !== 'waiting' ? ` · ${fmtMs(ms)}` : ''}
              </span>
              {p.live ? (
                <span className="kwwb-livedot kwwb-hide-sm" title={t('ins.live')}>
                  {t('rl.live')}
                </span>
              ) : null}
            </>
          ) : null}
        </div>
        <span className="kwwb-tspace" />
        <div className="kwwb-tgroup kwwb-actions">
          {p.actions.map((id) => (
            <button
              key={id}
              type="button"
              className={`kw-btn kw-btn-sm${PRIMARY.has(id) ? ' kw-btn-primary' : ''}`}
              onClick={() => p.onAction(id)}
              disabled={!!p.busy}
              aria-busy={p.busy === id || undefined}
              aria-label={t(ACTION_KEY[id])}
              title={t(ACTION_KEY[id])}
              data-run-act={id}
            >
              <Icon name={p.busy === id ? 'loader' : ACTION_ICON[id]} className={`kw-i-sm${p.busy === id ? ' kw-spin' : ''}`} />
              <span className="kwwb-label-sm">{t(ACTION_KEY[id])}</span>
            </button>
          ))}
          {p.onExport ? (
            <button type="button" className="kw-btn kw-btn-sm" onClick={p.onExport} aria-label={t('ins.export')} title={t('ins.exportTip')} data-run-act="export">
              <Icon name="download" className="kw-i-sm" />
              <span className="kwwb-label-sm">{t('ins.export')}</span>
            </button>
          ) : null}
          {p.onUseInput ? (
            <button type="button" className="kw-btn kw-btn-sm" onClick={p.onUseInput} aria-label={t('ins.useInput')} title={t('ins.useInput')} data-run-act="use-input">
              <Icon name="braces" className="kw-i-sm" />
              <span className="kwwb-label-sm">{t('ins.useInput')}</span>
            </button>
          ) : null}
        </div>
        <ZoomControls />
        <button type="button" className="kw-btn kw-btn-sm kwwb-only-narrow" onClick={() => p.onSheet(!p.sheet)} aria-label={t('tb.details')} aria-expanded={open}>
          <Icon name="panel-right" className="kw-i-sm" />
          <span className="kwwb-label-sm">{t('tb.details')}</span>
        </button>
      </div>
      {p.error ? (
        <div className="kwwb-banner">
          <div className="kwwb-bar is-warn" role="alert">
            <Icon name="alert" />
            <span>{t('ins.actionFailed', { message: p.error })}</span>
            <span className="kwwb-bar-acts">
              <button type="button" className="kw-btn kw-btn-sm" onClick={p.onDismissError}>
                {t('shared.close')}
              </button>
            </span>
          </div>
        </div>
      ) : null}
      <div className="kwwb-body">
        <div className="kwwb-stage" onClick={(e) => pickFrom(e.target)} onKeyDown={onStageKey}>
          {steps ? (
            <Canvas />
          ) : (
            <div className="kwwb-canvas">
              <div className="kwwb-insp-empty">
                <p>{t('ins.noDefinition')}</p>
              </div>
            </div>
          )}
          {p.license}
        </div>
        <aside className="kwwb-insp" aria-label={t('ins.run')}>
          {r && !hydrated ? (
            // What `Later` shows while loading, without a boundary in the server's HTML that hydration would redo (G-37).
            <div className="kwwb-loading" aria-busy="true" />
          ) : r ? (
            <Guard area="inspector">
              <Later>
                <RunDetail
                  record={r}
                  tab={p.tab}
                  onTab={p.onTab}
                  live={p.live}
                  onUseInput={p.onUseInput}
                  onPick={p.onPick}
                  onClose={narrow ? () => p.onSheet(false) : undefined}
                  {...p.detailProps}
                />
              </Later>
            </Guard>
          ) : (
            <div className="kwwb-insp-empty">
              <div className="kwwb-empty-ico">
                <Icon name="activity" className="kw-i-lg" />
              </div>
              <p>{t('ins.noRun')}</p>
            </div>
          )}
        </aside>
        <div className="kwwb-scrim" onClick={() => p.onSheet(false)} />
      </div>
      <div className="kw-sr-only" aria-live="polite">
        {announce}
      </div>
    </div>
  );
}
