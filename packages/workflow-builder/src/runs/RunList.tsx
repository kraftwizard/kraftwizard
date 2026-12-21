/**
 * `<RunList>`: a filterable list of runs fed by the host's `load`,
 * with Load more by cursor, and new and changed runs from the host's
 * `subscribe`. It never fetches on its own. The rows are a listbox:
 * arrow keys move, Enter opens.
 */
import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createStepRegistry, type RunRecord } from '@kraftwizard/workflow-core';
import { dirOf, loadErrorStrings, makeTranslate, type Translate } from '../i18n';
import { useStrings } from '../i18n/useStrings';
import { Icon } from '../ui/Icon';
import { contextKey, fmtMs, isFinal, runDuration, versionLabel } from './format';
import { ErrorText, NoAccess, StatusBadge, Time } from './parts';
import type { RunListFilters, RunListHandle, RunListProps, RunListStatusFilter } from './types';

const STATUSES: RunListStatusFilter[] = ['all', 'succeeded', 'failed', 'waiting', 'running', 'filtered'];
const RANGES: RunListFilters['range'][] = ['day', 'week', 'month', 'ever'];
const RANGE_MS: Record<RunListFilters['range'], number> = { day: 86_400_000, week: 7 * 86_400_000, month: 30 * 86_400_000, ever: Infinity };
const DEFAULT_FILTERS: RunListFilters = { status: 'all', mode: 'all', version: 'all', trigger: 'all', range: 'week' };

type Phase = 'loading' | 'ready' | 'error';

/** Whether a run pushed by `subscribe` belongs in the list as filtered. */
function matches(r: RunRecord, f: RunListFilters, now: number): boolean {
  if (f.status !== 'all' && r.status !== f.status) return false;
  if (f.mode !== 'all' && r.mode !== f.mode) return false;
  if (f.version !== 'all' && r.version !== f.version) return false;
  if (f.trigger !== 'all' && r.trigger?.type !== f.trigger) return false;
  const at = Date.parse(r.startedAt ?? r.queuedAt);
  return !Number.isFinite(at) || now - at <= RANGE_MS[f.range];
}

/**
 * A filterable list of runs, loaded a page at a time from the host's `load`
 *. Opening one calls `onOpen`.
 */
export const RunList = forwardRef<RunListHandle, RunListProps>(function RunList(props, ref) {
  // Without view runs the list never calls the host's load or subscribe (EMB-07).
  return props.permissions?.viewRuns === false ? <Denied {...props} handleRef={ref} /> : <List {...props} handleRef={ref} />;
});

type InnerProps = RunListProps & { handleRef: React.ForwardedRef<RunListHandle> };

/** The list's root and region: the host's class, theme, accent, direction and height. */
function Root({ props, t, children }: { props: RunListProps; t: Translate; children: React.ReactNode }) {
  const height = typeof props.height === 'number' ? `${props.height}px` : props.height;
  return (
    <div
      className={`kw-root${props.className ? ` ${props.className}` : ''}`}
      dir={props.dir ?? dirOf(t.locale)}
      lang={t.locale}
      data-kw-theme={props.theme && props.theme !== 'inherit' ? props.theme : undefined}
      style={{ height: height ?? '100%', ...(props.accent ? { '--kw-accent': props.accent } : {}) } as React.CSSProperties}
      data-kw-accent={props.accent ? '' : undefined}
    >
      <div className="kwrl" data-product="flow" role="region" aria-label={t('rl.title')}>
        {children}
      </div>
    </div>
  );
}

/** The list without view runs: its title and a short note; the handle does nothing. */
function Denied({ handleRef, ...props }: InnerProps) {
  const t = useMemo(() => makeTranslate(props.locale ?? 'en', props.messages), [props.locale, props.messages]);
  useImperativeHandle(handleRef, () => ({ reload: () => undefined, select: () => undefined }), []);
  return (
    <Root props={props} t={t}>
      <div className="kwrl-head">
        <h3>{t('rl.title')}</h3>
      </div>
      <NoAccess t={t} className="kwrl-state" />
    </Root>
  );
}

function List({ handleRef: ref, ...props }: InnerProps) {
  const uid = useId();
  const propsRef = useRef(props);
  propsRef.current = props;
  const report = useCallback((area: string, error: unknown) => {
    const onError = propsRef.current.onError;
    if (onError) {
      try {
        onError({ area, error });
      } catch {
        // A logger that throws must not break the list.
      }
    } else console.error(`[KraftWizard] ${area}:`, error);
  }, []);
  // Run errors by their code, once their strings load (EMB-21).
  const errors = useStrings(loadErrorStrings, props.locale ?? 'en', (e) => report('chunk', e));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useMemo(() => makeTranslate(props.locale ?? 'en', props.messages), [props.locale, props.messages, errors]);
  const registry = useMemo(() => props.registry ?? createStepRegistry(), [props.registry]);

  const [filters, setFilters] = useState<RunListFilters>(() => ({ ...DEFAULT_FILTERS, ...props.filters }));
  const [runs, setRuns] = useState<RunRecord[]>([]);
  // Runs the host's pause switch holds, apart from runs paused by hand (RUN-16).
  const [held, setHeld] = useState<ReadonlySet<string>>(() => new Set());
  const runsRef = useRef(runs);
  runsRef.current = runs;
  const [next, setNext] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [selected, setSelected] = useState<string | null>(props.selectedId ?? null);
  const [active, setActive] = useState(0);
  const token = useRef(0);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const nextRef = useRef(next);
  nextRef.current = next;
  const rows = useRef<Array<HTMLDivElement | null>>([]);
  const focusRow = useRef<number | null>(null);

  useEffect(() => setSelected(props.selectedId ?? null), [props.selectedId]);

  const load = useCallback(
    (append = false) => {
      const mine = ++token.current;
      setPhase('loading');
      const f = filtersRef.current;
      Promise.resolve()
        .then(() => propsRef.current.load({ ...f, cursor: append ? nextRef.current : null, context: propsRef.current.context }))
        .then((res) => {
          if (mine !== token.current) return;
          const page = res?.runs ?? [];
          setRuns((cur) => {
            if (!append) return page;
            const have = new Set(cur.map((r) => r.id));
            return [...cur, ...page.filter((r) => !have.has(r.id))];
          });
          setHeld((cur) => new Set([...(append ? cur : []), ...(res?.held ?? [])]));
          if (!append) setActive(0);
          setNext(res?.next ?? null);
          setPhase('ready');
        })
        .catch((e) => {
          if (mine !== token.current) return;
          report('load', e);
          setPhase('error');
        });
    },
    [report]
  );

  // The first page, and again whenever a filter, the tenant or the user changes (EMB-11).
  const hostKey = contextKey(props.context);
  useEffect(() => load(false), [filters, hostKey, load]);

  useEffect(
    () => () => {
      token.current++;
    },
    []
  );

  /* ------------------------------- live updates ------------------------------- */

  const hasSubscribe = typeof props.subscribe === 'function';
  useEffect(() => {
    const subscribe = propsRef.current.subscribe;
    if (!subscribe) return;
    let on = true;
    let unsub: (() => void) | void = undefined;
    try {
      unsub = subscribe((run) => {
        if (!on || !run || typeof run.id !== 'string') return;
        if (runsRef.current.some((r) => r.id === run.id)) {
          setRuns((cur) => cur.map((r) => (r.id === run.id ? run : r)));
          return;
        }
        if (!matches(run, filtersRef.current, Date.now())) return;
        // Keep the keyboard position on the same run as the new one lands on top.
        if (runsRef.current.length) setActive((a) => a + 1);
        setRuns((cur) => (cur.some((r) => r.id === run.id) ? cur : [run, ...cur]));
      }, propsRef.current.context);
    } catch (e) {
      report('subscribe', e);
    }
    return () => {
      on = false;
      try {
        if (typeof unsub === 'function') unsub();
      } catch (e) {
        report('subscribe', e);
      }
    };
  }, [hasSubscribe, hostKey, report]);

  // Relative times stay current.
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  useImperativeHandle(ref, () => ({ reload: () => load(false), select: (id) => setSelected(id) }), [load]);

  /* ---------------------------------- opening --------------------------------- */

  const open = (r: RunRecord, i: number) => {
    setSelected(r.id);
    setActive(i);
    const fn = propsRef.current.onOpen;
    if (!fn) return;
    try {
      fn(r);
    } catch (e) {
      report('onOpen', e);
    }
  };

  useEffect(() => {
    if (focusRow.current == null) return;
    rows.current[focusRow.current]?.focus();
    focusRow.current = null;
  });

  const onListKey = (e: KeyboardEvent) => {
    if (!runs.length) return;
    const cur = Math.min(active, runs.length - 1);
    let to = -1;
    if (e.key === 'ArrowDown') to = Math.min(runs.length - 1, cur + 1);
    else if (e.key === 'ArrowUp') to = Math.max(0, cur - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = runs.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open(runs[cur], cur);
      return;
    }
    if (to < 0) return;
    e.preventDefault();
    setActive(to);
    focusRow.current = to;
  };

  /* --------------------------------- rendering -------------------------------- */

  const set = <K extends keyof RunListFilters>(k: K, v: RunListFilters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  // Options come from the runs loaded (or the host's versions), plus the one chosen, so a filter never shows blank.
  const versions = useMemo(() => {
    const list = props.versions ?? runs.map((r) => r.version).filter((v): v is number => typeof v === 'number');
    return [...new Set([...list, ...(filters.version !== 'all' ? [filters.version] : [])])].sort((a, b) => b - a);
  }, [props.versions, runs, filters.version]);
  const triggers = useMemo(
    () => [...new Set([...runs.map((r) => r.trigger?.type).filter((x): x is string => !!x), ...(filters.trigger !== 'all' ? [filters.trigger] : [])])],
    [runs, filters.trigger]
  );
  const triggerLabel = (type: string) => t(`step.${type}`, null, registry.get(type)?.label ?? type);

  const activeIndex = Math.min(active, Math.max(0, runs.length - 1));

  let body: React.ReactNode;
  if (phase === 'loading' && !runs.length) {
    body = (
      <div className="kwrl-state" role="status">
        <Icon name="loader" className="kw-i-sm kw-spin" />
        {t('rl.loading')}
      </div>
    );
  } else if (phase === 'error' && !runs.length) {
    body = (
      <div className="kwrl-state" role="alert">
        <Icon name="alert" className="kw-i-sm" />
        {t('rl.error')}{' '}
        <button type="button" className="kwwb-linkbtn" onClick={() => load(false)}>
          {t('rl.retry')}
        </button>
      </div>
    );
  } else if (!runs.length) {
    body = (
      <div className="kwrl-state" role="status">
        {t('rl.empty')}
      </div>
    );
  } else {
    body = (
      <>
        <div
          className="kwrl-list"
          role="listbox"
          aria-label={t('rl.title')}
          aria-busy={phase === 'loading' || undefined}
          onKeyDown={onListKey}
        >
          {runs.map((r, i) => {
            const ms = runDuration(r);
            const status = r.status === 'paused' && (r.held || held.has(r.id)) ? 'held' : r.status;
            return (
              <div
                key={r.id}
                ref={(el) => {
                  rows.current[i] = el;
                }}
                id={`${uid}-run-${i}`}
                className={`kwrl-row${selected === r.id ? ' is-sel' : ''}`}
                role="option"
                aria-selected={selected === r.id}
                aria-label={`${t(`st.${status}`, null, status)}, ${r.id}`}
                tabIndex={i === activeIndex ? 0 : -1}
                data-run-id={r.id}
                onClick={() => open(r, i)}
                onFocus={() => setActive(i)}
              >
                <StatusBadge status={status} t={t} />
                <span className="kwrl-id">
                  <code>{r.id}</code>
                  <small>
                    {r.trigger ? triggerLabel(r.trigger.type) : ''}
                    {r.error?.message ? (
                      <>
                        {' · '}
                        <ErrorText t={t} error={r.error} />
                      </>
                    ) : null}
                  </small>
                </span>
                <span className="kwrl-meta">
                  <Time iso={r.startedAt ?? r.queuedAt} t={t} rel />
                  <span className="kw-badge kw-flow">{versionLabel(r, t)}</span>
                  {r.mode === 'test' ? <span className="kw-badge kw-spark">{t('ins.test')}</span> : null}
                  <span className="kwrl-ms">{ms != null && isFinal(r.status) ? fmtMs(ms) : '—'}</span>
                </span>
              </div>
            );
          })}
        </div>
        {phase === 'error' ? (
          <div className="kwrl-state" role="alert">
            <Icon name="alert" className="kw-i-sm" />
            {t('rl.error')}{' '}
            <button type="button" className="kwwb-linkbtn" onClick={() => load(!!next)}>
              {t('rl.retry')}
            </button>
          </div>
        ) : next ? (
          <button type="button" className="kw-btn kw-btn-sm kwrl-more" onClick={() => load(true)} disabled={phase === 'loading'} aria-busy={phase === 'loading' || undefined}>
            {phase === 'loading' ? <Icon name="loader" className="kw-i-sm kw-spin" /> : null}
            {phase === 'loading' ? t('rl.loading') : t('rl.more')}
          </button>
        ) : null}
      </>
    );
  }

  return (
    <Root props={props} t={t}>
      <div className="kwrl-head">
        <h3>{t('rl.title')}</h3>
        {hasSubscribe ? (
          <span className="kwwb-livedot" title={t('ins.live')}>
            {t('rl.live')}
          </span>
        ) : null}
      </div>
      <div className="kwrl-chips" role="group" aria-label={t('rl.status')}>
        {STATUSES.map((s) => (
          <button key={s} type="button" className="kw-chip" aria-pressed={filters.status === s} onClick={() => set('status', s)}>
            {s === 'all' ? t('rl.all') : t(`st.${s}`, null, s)}
          </button>
        ))}
      </div>
      <div className="kwrl-selects">
        <label>
          <span className="kw-sr-only">{t('rl.mode')}</span>
          <select className="kw-select" value={filters.mode} onChange={(e) => set('mode', e.target.value as RunListFilters['mode'])}>
            <option value="all">{t('rl.allModes')}</option>
            <option value="production">{t('rl.prod')}</option>
            <option value="test">{t('rl.test')}</option>
          </select>
        </label>
        <label>
          <span className="kw-sr-only">{t('rl.version')}</span>
          <select className="kw-select" value={String(filters.version)} onChange={(e) => set('version', e.target.value === 'all' ? 'all' : Number(e.target.value))}>
            <option value="all">{t('rl.allVersions')}</option>
            {versions.map((v) => (
              <option key={v} value={String(v)}>
                {t('ins.version', { v })}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="kw-sr-only">{t('rl.trigger')}</span>
          <select className="kw-select" value={filters.trigger} onChange={(e) => set('trigger', e.target.value)}>
            <option value="all">{t('rl.allTriggers')}</option>
            {triggers.map((type) => (
              <option key={type} value={type}>
                {triggerLabel(type)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="kw-sr-only">{t('rl.range')}</span>
          <select className="kw-select" value={filters.range} onChange={(e) => set('range', e.target.value as RunListFilters['range'])}>
            {RANGES.map((r) => (
              <option key={r} value={r}>
                {t(`rl.${r}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {body}
    </Root>
  );
}
