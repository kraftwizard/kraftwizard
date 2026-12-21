/**
 * `<WorkflowBuilder>`: the embeddable workflow editor. It owns the editor
 * and UI stores, turns the host's options into the context every part reads,
 * and implements the actions (graph edits through `editor/operations`, test
 * runs, save and publish). The editor stores nothing itself: the host owns
 * saving, publishing, versions and production runs.
 */
import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { motion, useSize } from '../ui/layout';
import { ReactFlowProvider, type ReactFlowInstance } from '@xyflow/react';
import { checkTestCase, createStepRegistry, type RunRecord, type Runtime, type TestCaseResult, type WorkflowDefinition, type WorkflowEdge, type WorkflowNode } from '@kraftwizard/workflow-core';
import { EditorStore } from '../editor/store';
import * as ops from '../editor/operations';
import { dirOf, loadLocaleExtras, makeTranslate, type Translate } from '../i18n';
import { useLicense, LicenseWatermark } from '../license';
import { Icon } from '../ui/Icon';
import {
  BuilderContext,
  DEFAULT_FEATURES,
  DEFAULT_PERMISSIONS,
  Store,
  resolveAllowed,
  useEditor,
  useUi,
  type BuilderActions,
  type BuilderContextValue,
  type PanelId,
  type UiState,
  useBuilder,
  useStable,
} from './context';
import type { SaveConflict, WorkflowBuilderHandle, WorkflowBuilderProps } from './types';
import { Toolbar } from './Toolbar';
import { Canvas } from './canvas/Canvas';
import { Library } from './panels/Library';
import { Comments, Copilot, Later, Outline, SettingsPanel, Templates, TestCases, Versions } from './lazy';
import { useTheme } from '../ui/theme';
import type { CollabHandle } from '../collab/session';
import { Inspector } from './inspector/Inspector';
import { RunPanel } from './run/RunPanel';
import { dryRun, expectFrom, isolateStep, trimTo } from './run/testRun';
import { formTestInput } from './inspector/data';
import { connectionsOf } from './inspector/state';
import { Overlays } from './overlays/Overlays';
import { Banner } from './Banner';
import { Toasts } from './Toasts';
import { Guard } from './Guard';

/** Copied steps, shared by every editor on the page: what pastes when the system clipboard has none. */
let CLIPBOARD: ops.Clipboard | null = null;
/** The type of copied steps on the system clipboard. */
const CLIP_MIME = 'application/x-kraftwizard-steps+json';

const isMac = () => /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');
const isTyping = (el: EventTarget | null) => {
  const e = el as HTMLElement | null;
  return !!e && (e.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName));
};
/** Text the person has selected inside `root`, which Ctrl/⌘ C and A leave to the browser. */
const textSelected = (root: Element | null) => {
  const s = globalThis.getSelection?.();
  return !!s && !s.isCollapsed && !!root?.contains(s.anchorNode) && !!s.toString().trim();
};

/**
 * The embeddable workflow editor. The host owns the definition and storage: it
 * passes a definition in, and stores the ones `onSave` and `onPublish`
 * receive.
 */
export const WorkflowBuilder = forwardRef<WorkflowBuilderHandle, WorkflowBuilderProps>(function WorkflowBuilder(props, ref) {
  return (
    <ReactFlowProvider>
      <Builder {...props} handleRef={ref} />
    </ReactFlowProvider>
  );
});

function Builder({ handleRef, ...props }: WorkflowBuilderProps & { handleRef: React.ForwardedRef<WorkflowBuilderHandle> }) {
  const uid = useId().replace(/:/g, '');
  const rootRef = useRef<HTMLDivElement>(null);
  const flow = useRef<ReactFlowInstance | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const registry = useMemo(() => props.registry ?? createStepRegistry(), [props.registry]);
  // The same objects while nothing in them changes, so the context below stays the same too (G-19).
  const permissions = useStable({ ...DEFAULT_PERMISSIONS, ...props.permissions });
  const features = useStable({ ...DEFAULT_FEATURES, ...props.features, ...(props.onTestRun ? {} : { liveTestRuns: false }), ...(props.versions ? {} : { versions: false }) });
  const allowedKey = props.allowedSteps ? props.allowedSteps.join('|') : '';
  const allowed = useMemo(() => resolveAllowed(registry, props.allowedSteps), [registry, allowedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Strings that load after the editor (Spanish step help) give a new `t`, so everything shows them.
  const [extras, setExtras] = useState(0);
  useEffect(() => {
    let live = true;
    // Without them, settings help shows in English.
    loadLocaleExtras(props.locale ?? 'en')?.then(
      () => live && setExtras((n) => n + 1),
      (e) => report('chunk', e, 'messages')
    );
    return () => {
      live = false;
    };
  }, [props.locale]);
  // Inline `messages` with the same strings keep the same `t`, so nothing that depends on it starts over (G-21).
  const messages = useStable(props.messages);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useMemo(() => makeTranslate(props.locale ?? 'en', messages), [props.locale, messages, extras]);
  const dir = props.dir ?? dirOf(t.locale);
  const license = useLicense(props.licenseKey);

  const storeRef = useRef<EditorStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = new EditorStore(props.definition ?? { id: 'wf_new', schemaVersion: 1, name: 'Untitled', nodes: [], edges: [] }, {
      registry,
      allowedSteps: props.allowedSteps ?? null,
      validate: (d) => propsRef.current.validate?.(d) ?? [],
      onHostError: (area, error) => report(area, error),
      // Typing waits for a pause before the checks run again (G-19).
      checkDelay: 250,
    });
    storeRef.current.setRevision(props.revision ?? null);
  }
  const store = storeRef.current;

  const uiRef = useRef<Store<UiState> | null>(null);
  if (!uiRef.current) {
    uiRef.current = new Store<UiState>({
      panel: null,
      inspectorOpen: true,
      inspectorTab: 'settings',
      focusField: null,
      overlay: null,
      toasts: [],
      run: { running: false, mode: 'dry', record: null, log: [], error: null },
      breakpoints: [],
      testResults: null,
      diff: null,
      collab: false,
      peers: [],
      comments: [],
      runPanelOpen: false,
      testMode: 'dry',
      liveConfirmed: false,
      testInput: props.sampleInput ?? null,
      pins: {},
      outcomes: {},
      size: 'xl',
      zoom: 1,
      saving: false,
      saveError: null,
      viewing: null,
      versionsNonce: 0,
      announce: '',
    });
  }
  const ui = uiRef.current;
  // Viewing a published version is read-only too.
  const viewing = useSyncExternalStore(ui.subscribe, () => ui.get().viewing !== null, () => false);
  const readOnly = !!props.readOnly || !permissions.edit || viewing;

  function report(area: string, error: unknown, id?: string) {
    const onError = propsRef.current.onError;
    if (onError) {
      try {
        onError(id === undefined ? { area, error } : { area, error, id });
      } catch {
        // A logger that throws must not break the editor either.
      }
    } else console.error(`[KraftWizard] ${area}:`, error);
  }

  useEffect(() => store.setOptions({ registry, allowedSteps: props.allowedSteps ?? null }), [store, registry, allowedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // References checked against output schemas (MAP-02, MAP-05): their own chunk, so the first paint doesn't wait for them.
  useEffect(() => {
    let on = true;
    import('./inspector/typecheck').then(
      (m) => on && store.setOptions({ checks: (d) => m.typeIssues(d, registryRef.current, propsRef.current.formSchema, tRef.current) }),
      (e) => report('chunk', e, 'checks')
    );
    return () => {
      on = false;
    };
  }, [store]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------- host events ------------------------------- */

  useEffect(() => {
    let prev = store.getState();
    // With `changeDebounce`, one onChange once the edits stop, with the latest definition (G-36).
    let later: { timer: ReturnType<typeof setTimeout>; run: () => void } | null = null;
    const changed = () => {
      const p = propsRef.current;
      const ms = p.changeDebounce ?? 0;
      const source = store.changeSource;
      const run = () => {
        later = null;
        call('onChange', propsRef.current.onChange, store.getState().definition, { source });
      };
      if (later) clearTimeout(later.timer);
      later = ms > 0 ? { timer: setTimeout(() => later?.run(), ms), run } : null;
      if (!later) run();
    };
    const stop = store.subscribe(() => {
      const s = store.getState();
      const p = propsRef.current;
      if (s.definition !== prev.definition) {
        if (p.onChange) changed();
        emit('change', s.definition);
      }
      if (s.dirty !== prev.dirty) {
        call('onDirtyChange', p.onDirtyChange, s.dirty);
        emit('dirty', s.dirty);
      }
      if (s.issues !== prev.issues) {
        const list = s.issues.map(({ code, level, message, nodeId, field }) => ({ code, level, message, nodeId, field }));
        call('onValidate', p.onValidate, list);
        emit('validate', list);
      }
      if (s.selection[0] !== prev.selection[0]) {
        // Every change, from a click, a key, the handle or a deletion, including to nothing (G-36).
        call('onSelect', p.onSelect, s.selection[0] ?? null);
        emit('select', s.selection[0] ?? null);
      }
      prev = s;
    });
    return () => {
      stop();
      // A change still waiting is the host's to hear.
      if (later) {
        clearTimeout(later.timer);
        later.run();
      }
    };
  }, [store]); // eslint-disable-line react-hooks/exhaustive-deps

  function emit(name: Parameters<BuilderActions['emit']>[0], payload: unknown) {
    call('onEvent', propsRef.current.onEvent, name, payload);
  }

  function call<A extends unknown[], R>(area: string, fn: ((...args: A) => R) | undefined, ...args: A): R | undefined {
    if (!fn) return undefined;
    try {
      return fn(...args);
    } catch (e) {
      report(area, e);
      return undefined;
    }
  }

  /* --------------------------------- actions --------------------------------- */

  const toastSeq = useRef(0);
  const runAbort = useRef<AbortController | null>(null);
  /** The co-editing session, once it has joined. */
  const collabRef = useRef<CollabHandle | null>(null);
  /** The dry run's runtime, so a run paused at a breakpoint can continue. */
  const dryRuns = useRef<{ runtime?: Runtime }>({});

  const tRef = useRef(t);
  tRef.current = t;
  const registryRef = useRef(registry);
  registryRef.current = registry;
  /** Answers from `onSave` still to come, so a late one can tell whether a newer save went out. */
  const saveSeq = useRef(0);

  // The actions read `t` and the registry when called, so they stay one object for the editor's life (G-21).
  const actions: BuilderActions = useMemo(() => {
    const t = Object.assign((...a: Parameters<Translate>) => tRef.current(...a), { n: (...a: Parameters<Translate['n']>) => tRef.current.n(...a) }) as Translate;
    const reg = () => registryRef.current;
    const def = () => store.getState().definition;
    const name = (id: string) => def().nodes.find((n) => n.id === id)?.name ?? id;
    const toast: BuilderActions['toast'] = (message, options = {}) => {
      const id = ++toastSeq.current;
      ui.set((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, ...options }] }));
      setTimeout(() => ui.set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), options.action ? 6000 : 3500);
    };
    const announce = (message: string) => ui.set({ announce: message });
    const wide = () => ui.get().size === 'xl' || ui.get().size === 'lg';
    const guard = () => {
      if (readOnlyRef.current || ui.get().run.running) {
        toast(t('ro.blocked'));
        return false;
      }
      return true;
    };
    const refuse = (r: ops.Refusal) => {
      const msg =
        r.reason === 'used'
          ? t('conn.used', { port: '', name: name(r.detail ?? '') })
          : r.reason === 'cycle'
            ? t('conn.cycle')
            : r.reason === 'toTrigger'
              ? t('conn.toTrigger')
              : r.reason === 'oneTrigger'
                ? t('lib.oneTrigger')
                : r.reason === 'notAllowed'
                  ? t('paste.refused', { types: '' })
                  : r.reason === 'fromEnd'
                    ? t('conn.fromEnd', { name: name(r.detail ?? '') })
                    : t('conn.none');
      toast(msg, { tone: 'error' });
      announce(msg);
    };
    /**
     * Runs a deletion. Deleting the focused step or connection takes focus with it to the page, out of reach of
     * the editor's keys; it goes to the canvas instead, so Ctrl/⌘ Z still works.
     */
    const keepingFocus = (run: () => void) => {
      const had = !!rootRef.current?.contains(document.activeElement);
      run();
      if (!had) return;
      const back = () => {
        const active = document.activeElement;
        if (!active || active === document.body) rootRef.current?.querySelector<HTMLElement>('.kwwb-canvas')?.focus({ preventScroll: true });
      };
      back();
      requestAnimationFrame(back);
    };
    /** Runs a deletion once the host's `onBeforeDelete` agrees, now or when its promise does; `false` keeps them. */
    const vetted = (steps: string[], edges: WorkflowEdge[], go: () => void) => {
      const ask = propsRef.current.onBeforeDelete;
      if (!ask) return go();
      const ok = call('onBeforeDelete', ask, { steps: def().nodes.filter((n) => steps.includes(n.id)), edges });
      if (ok instanceof Promise) ok.then((yes) => yes !== false && go(), (e) => report('onBeforeDelete', e));
      else if (ok !== false) go();
    };
    const pasteSteps = (clip: ops.Clipboard, refused: string[]) => {
      const r = ops.paste(def(), reg(), clip, allowedRef.current);
      if (!r.ok) return refuse(r);
      store.apply(r.definition, { select: r.value.ids });
      const types = [...new Set([...refused, ...r.value.refused])];
      if (types.length) toast(t('paste.refused', { types: types.join(', ') }), { tone: 'error' });
      else toast(t.n('paste.done', r.value.ids.length));
    };

    /** A test run's events, into the run log; a breakpoint marks where it paused. */
    const makeOnEvent = (ctl: AbortController) => (e: { type: string; nodeId?: string; data?: Record<string, unknown> }) => {
      if (ctl.signal.aborted) return;
      if (e.type === 'run.paused' && e.data?.by === 'breakpoint' && e.nodeId) ui.set((s) => ({ run: { ...s.run, pausedAt: e.nodeId } }));
      if (e.type.startsWith('step.') && e.nodeId) {
        const err = e.data?.error as { message?: string; code?: string; field?: string } | undefined;
        const status = e.type === 'step.failed' && e.data?.willRetry ? 'retry' : e.type.slice(5);
        const message = err?.message ?? (typeof e.data?.message === 'string' ? e.data.message : undefined);
        // A retry's wait and an error's field, for the log (TST-09).
        const wait = typeof e.data?.retryInMs === 'number' ? e.data.retryInMs : undefined;
        const field = typeof err?.field === 'string' ? err.field : undefined;
        const code = err?.message && typeof err.code === 'string' ? err.code : undefined;
        ui.set((s) => ({ run: { ...s.run, log: [...s.run.log, { nodeId: e.nodeId!, status, at: Date.now(), message, code, wait, field }] } }));
        emit('run:step', e);
      }
    };
    const finishRun = (record: RunRecord, ctl: AbortController): RunRecord | null => {
      // Cancelled while it ran: the result no longer counts.
      if (ctl.signal.aborted) return null;
      const steps = Object.keys(record.steps).length;
      ui.set((s) => ({ run: { ...s.run, running: false, record, pausedAt: record.status === 'paused' ? s.run.pausedAt : null } }));
      const paused = record.status === 'paused' ? ui.get().run.pausedAt : null;
      announce(
        paused
          ? t('bp.paused', { name: name(paused) }, 'Test run paused before “{name}”')
          : t('run.announce', { status: t(`st.${record.status}`, null, record.status), n: steps }, 'Test run finished: {status}, {n} steps')
      );
      if (!paused) emit('run:end', record);
      return record;
    };
    const failRun = (e: unknown, m: 'dry' | 'live', ctl: AbortController): null => {
      if (ctl.signal.aborted) return null;
      // A definition with problems is the person's to fix, not a host error.
      if (m === 'live' || (e as Error)?.name !== 'InvalidDefinitionError') report('testRun', e);
      const message = e instanceof Error ? e.message : String(e);
      // The runtime's errors carry a code, such as `input.invalid`, to show it by (EMB-21).
      const code = typeof (e as { code?: unknown } | null)?.code === 'string' ? (e as { code: string }).code : undefined;
      ui.set((s) => ({ run: { ...s.run, running: false, error: message, errorCode: code, pausedAt: null } }));
      announce(t('run.failedAnnounce', { msg: message }));
      emit('run:end', null);
      return null;
    };

    const a: BuilderActions = {
      select(id, o = {}) {
        if (!id) {
          store.select([]);
          return;
        }
        const cur = store.getState().selection;
        store.select(o.additive ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : [id]);
        if (wide()) ui.set({ inspectorOpen: true });
        if (o.reveal && flow.current) {
          const n = def().nodes.find((x) => x.id === id);
          if (n) flow.current.setCenter((n.x ?? 0) + ops.NODE_W / 2, (n.y ?? 0) + ops.NODE_H / 2, { zoom: flow.current.getZoom(), duration: motion(300) });
        }
      },
      addStep(type, where = {}) {
        if (!guard()) return null;
        if (allowedRef.current && !allowedRef.current.has(type)) {
          refuse({ ok: false, reason: 'notAllowed' });
          return null;
        }
        const d = def();
        const r = where.edgeId
          ? ops.insertOnEdge(d, reg(), where.edgeId, type)
          : where.from
            ? ops.addAfter(d, reg(), where.from, type, where.port, where.branch)
            : ops.addFree(d, reg(), type, where.at ?? nextFreeSpot(d));
        if (!r.ok) {
          refuse(r);
          return null;
        }
        store.apply(r.definition, { select: [r.value.id] });
        ui.set({ inspectorOpen: wide(), inspectorTab: 'settings', overlay: null });
        announce(`${r.value.name}`);
        return r.value.id;
      },
      connect(from, port, to) {
        if (!guard()) return false;
        const r = ops.connect(def(), reg(), from, port, to);
        if (!r.ok) {
          refuse(r);
          return false;
        }
        store.apply(r.definition);
        announce(t('conn.done', { a: name(from), b: name(to) }));
        return true;
      },
      deleteEdge(edgeId) {
        if (!guard()) return;
        const edge = def().edges.find((e) => e.id === edgeId);
        if (!edge) return;
        vetted([], [edge], () => {
          const d = def();
          keepingFocus(() => store.apply({ ...d, edges: d.edges.filter((e) => e.id !== edgeId) }));
          // Every delete offers Undo (CNV-07).
          const label = t('conn.deleted');
          toast(label, { action: { label: t('tb.undo'), run: () => a.undo() } });
          announce(label);
        });
      },
      deleteSteps(ids) {
        if (!guard() || !ids.length || !featuresRef.current.delete) return;
        const set = new Set(ids);
        vetted(ids, def().edges.filter((e) => set.has(e.from) || set.has(e.to)), () => {
          const label = ids.length === 1 ? t('del.toast', { name: name(ids[0]) }) : t('del.many', { n: ids.length });
          keepingFocus(() => store.apply(ops.deleteSteps(def(), ids), { select: [] }));
          toast(label, { action: { label: t('tb.undo'), run: () => a.undo() } });
          announce(label);
        });
      },
      duplicate(id) {
        // Every way in, the toolbar's, a step's and Ctrl/⌘ D, honours the features and the allowed steps (G-23).
        if (!guard() || !featuresRef.current.duplicate) return;
        const type = def().nodes.find((n) => n.id === id)?.type;
        if (type && allowedRef.current && !allowedRef.current.has(type)) return refuse({ ok: false, reason: 'notAllowed' });
        const r = ops.duplicateStep(def(), reg(), id);
        if (!r.ok) return refuse(r);
        store.apply(r.definition, { select: [r.value.id] });
      },
      updateNode(id, patch, coalesce) {
        if (!guard()) return;
        const d = def();
        store.apply({ ...d, nodes: d.nodes.map((n) => (n.id === id ? ({ ...n, ...patch } as WorkflowNode) : n)) }, { coalesce: coalesce && `${id}:${coalesce}` });
      },
      updateSettings(id, settings, coalesce) {
        if (!guard()) return;
        const d = def();
        store.apply({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, settings } : n)) }, { coalesce: coalesce && `${id}:settings:${coalesce}` });
      },
      updateWorkflow(patch, coalesce) {
        if (!guard()) return;
        store.apply({ ...def(), ...patch }, { coalesce: coalesce && `wf:${coalesce}` });
      },
      moveNodes(positions) {
        if (readOnlyRef.current) return;
        const at = new Map(positions.map((p) => [p.id, p]));
        const d = def();
        if (d.nodes.every((n) => !at.has(n.id) || (at.get(n.id)!.x === n.x && at.get(n.id)!.y === n.y))) return;
        store.apply({ ...d, nodes: d.nodes.map((n) => (at.has(n.id) ? { ...n, x: Math.round(at.get(n.id)!.x), y: Math.round(at.get(n.id)!.y) } : n)) });
      },
      addNote(at) {
        if (!guard() || !featuresRef.current.notes) return null;
        // The middle of the visible canvas, less half a note.
        const box = rootRef.current?.querySelector('.kwwb-canvas')?.getBoundingClientRect();
        const c = box && flow.current ? flow.current.screenToFlowPosition({ x: box.left + box.width / 2 - 110, y: box.top + box.height / 2 - 60 }) : null;
        const r = ops.addNote(def(), at ?? c ?? { x: 0, y: 0 }, '');
        store.apply(r.definition);
        announce(t('note.added'));
        return r.note.id;
      },
      updateNote(id, patch, coalesce) {
        if (!guard()) return;
        store.apply(ops.updateNote(def(), id, patch), { coalesce: coalesce && `note:${id}:${coalesce}` });
      },
      deleteNote(id) {
        if (!guard()) return;
        store.apply(ops.deleteNote(def(), id));
        toast(t('note.deleted'), { action: { label: t('tb.undo'), run: () => a.undo() } });
      },
      groupSteps(ids) {
        if (!guard() || !featuresRef.current.notes) return;
        const r = ops.groupSteps(def(), ids, t('group.default'));
        if (!r) return;
        store.apply(r.definition);
        announce(t.n('group.made', r.group.nodes.length));
      },
      updateGroup(id, patch, coalesce) {
        if (!guard()) return;
        store.apply(ops.updateGroup(def(), id, patch), { coalesce: coalesce && `group:${id}:${coalesce}` });
      },
      ungroup(id) {
        if (!guard()) return;
        store.apply(ops.ungroup(def(), id));
      },
      copy(data) {
        const ids = store.getState().selection;
        if (!ids.length || !featuresRef.current.copyPaste) return false;
        CLIPBOARD = ops.copySteps(def(), ids);
        // Typed, so another tab or another copy of the editor knows what it is (G-24).
        const json = JSON.stringify({ kraftwizard: 'steps/1', schemaVersion: def().schemaVersion, ...CLIPBOARD });
        if (data) {
          data.setData(CLIP_MIME, json);
          data.setData('text/plain', json);
        } else
          try {
            void navigator.clipboard?.writeText(json).catch(() => undefined);
          } catch {
            // The system clipboard is optional; the in-page one is enough.
          }
        toast(t.n('copy.done', ids.length));
        return true;
      },
      cut(data) {
        // Without copy and paste, or delete, cut would only delete, or only copy (G-23).
        if (featuresRef.current.delete && a.copy(data)) a.deleteSteps(store.getState().selection);
      },
      paste(data) {
        if (!guard() || !featuresRef.current.copyPaste) return;
        const local = () => (CLIPBOARD ? pasteSteps(CLIPBOARD, []) : toast(t('paste.empty')));
        const from = (text: string) => {
          if (!/"kraftwizard"\s*:\s*"steps\//.test(text)) return local();
          // From another tab or app, so untrusted: through the same checks as an imported workflow (G-24).
          import('./clipboard').then(
            (m) => {
              if (!guard()) return;
              try {
                const r = m.readSteps(text, { registry: reg(), allowed: allowedRef.current, current: def() });
                pasteSteps(r.clip, r.refused);
              } catch (e) {
                toast(t('import.bad', { msg: (e as Error).message }), { tone: 'error' });
              }
            },
            (e) => report('chunk', e, 'clipboard')
          );
        };
        if (data) return from(data.getData(CLIP_MIME) || data.getData('text/plain'));
        // The toolbar, or a browser that sent no paste event: ask for the system clipboard, which may prompt.
        const read = globalThis.navigator?.clipboard?.readText?.bind(navigator.clipboard);
        if (!read) return local();
        read().then(from, local);
      },
      tidy() {
        if (!guard() || !featuresRef.current.autoLayout) return;
        store.apply(ops.tidy(def(), reg()));
        requestAnimationFrame(() => flow.current?.fitView({ padding: 0.2, maxZoom: 1, duration: motion(300) }));
      },
      // Undo from a toast takes the toast away with focus in it: focus goes to the canvas, not the page (EMB-28).
      undo: () => void (!readOnlyRef.current && !ui.get().run.running && keepingFocus(() => store.undo())),
      redo: () => void (!readOnlyRef.current && !ui.get().run.running && keepingFocus(() => store.redo())),
      fit: () => void flow.current?.fitView({ padding: 0.2, maxZoom: 1, duration: motion(300) }),
      zoomBy: (f) => void flow.current?.zoomTo(Math.min(2, Math.max(0.25, (flow.current?.getZoom() ?? 1) * f)), { duration: motion(150) }),
      zoomTo: (z) => void flow.current?.zoomTo(z, { duration: motion(150) }),
      async testRun(mode, options = {}) {
        const p = propsRef.current;
        const u = ui.get();
        if (!permissionsRef.current.test || !featuresRef.current.testRuns || u.run.running) return null;
        if (u.viewing) {
          toast(t('run.viewing'));
          return null;
        }
        const m = mode ?? u.testMode;
        const full = def();
        if (!full.nodes.some((n) => reg().get(n.type)?.trigger)) {
          toast(t('run.addTrigger'));
          return null;
        }
        // "Test this step": stop after the step (TST-05).
        const d = options.only ? trimTo(full, reg(), options.only) : full;
        if (!d) {
          toast(t('run.notConnected', { name: name(options.only!) }, 'Connect “{name}” to the trigger to test it'), { tone: 'error' });
          return null;
        }
        if (m === 'live') {
          if (!p.onTestRun || !featuresRef.current.liveTestRuns) {
            toast(t('run.liveOff'));
            return null;
          }
          if (!ui.get().liveConfirmed) {
            const ok = await new Promise<boolean>((resolve) => ui.set({ overlay: { kind: 'liveConfirm', resolve } }));
            ui.set({ overlay: null });
            if (!ok) return null;
            ui.set({ liveConfirmed: true });
          }
        }
        const { outcomes, testInput } = ui.get();
        const breakpoints = featuresRef.current.breakpoints ? ui.get().breakpoints : [];
        // Without test input, a form trigger's comes from its form (MAP-06).
        const input = testInput ?? formTestInput(full, reg(), p.formSchema) ?? {};
        // "Test this step" runs only the step, on what the inspector shows the steps before it output (TST-02).
        const alone = options.only ? isolateStep({ definition: full, registry: reg(), id: options.only, pins: ui.get().pins, input, record: ui.get().run.record, env: p.env, formSchema: p.formSchema }) : null;
        const { definition: target, pins } = alone ?? { definition: d, pins: ui.get().pins };
        const ctl = new AbortController();
        runAbort.current = ctl;
        ui.set({ run: { running: true, mode: m, record: null, log: [], error: null, only: options.only ?? null, pausedAt: null }, runPanelOpen: true });
        emit('run:start', { mode: m, only: options.only ?? null });
        const onEvent = makeOnEvent(ctl);
        let record: RunRecord | null = null;
        dryRuns.current = {};
        try {
          record =
            m === 'live'
              ? await p.onTestRun!({ definition: target, input, outcomes, pins, mode: 'live', breakpoints }, { onEvent, signal: ctl.signal })
              : await dryRun({ definition: target, input, registry: reg(), handlers: p.handlers, samples: p.samples, env: p.env, pins, outcomes, breakpoints, onEvent, session: dryRuns.current });
          return finishRun(record, ctl);
        } catch (e) {
          return failRun(e, m, ctl);
        } finally {
          if (runAbort.current === ctl) runAbort.current = null;
        }
      },
      async continueTestRun(stop = false) {
        const p = propsRef.current;
        const u = ui.get();
        const prev = u.run.record;
        if (u.run.running || !prev || prev.status !== 'paused') return null;
        if (u.run.mode === 'live' && !p.onContinueTestRun) return null;
        const ctl = new AbortController();
        runAbort.current = ctl;
        ui.set((s) => ({ run: { ...s.run, running: true, pausedAt: null } }));
        const onEvent = makeOnEvent(ctl);
        try {
          const record =
            u.run.mode === 'live'
              ? await p.onContinueTestRun!(prev, stop ? 'stop' : 'continue', { onEvent, signal: ctl.signal })
              : await dryRuns.current.runtime!.continueTest('builder', prev.id, { stop, onEvent });
          return finishRun(record, ctl);
        } catch (e) {
          return failRun(e, u.run.mode, ctl);
        } finally {
          if (runAbort.current === ctl) runAbort.current = null;
        }
      },
      toggleBreakpoint(id) {
        ui.set((s) => ({ breakpoints: s.breakpoints.includes(id) ? s.breakpoints.filter((x) => x !== id) : [...s.breakpoints, id] }));
        announce(ui.get().breakpoints.includes(id) ? t('bp.on', { name: name(id) }, 'Test runs pause before “{name}”') : t('bp.off', { name: name(id) }, 'Test runs no longer pause before “{name}”'));
      },
      saveTestCase() {
        const u = ui.get();
        const r = u.run.record;
        if (!guard() || !r || u.run.running || r.status === 'paused') return null;
        const d = def();
        const tests = d.tests ?? [];
        const id = `t${Date.now().toString(36)}`;
        const tc = { id, name: t('tc.name', { n: tests.length + 1 }), input: u.testInput ?? {}, ...(Object.keys(u.outcomes).length ? { outcomes: { ...u.outcomes } } : {}), ...(Object.keys(u.pins).length ? { pins: { ...u.pins } } : {}), expect: expectFrom(r) };
        store.apply({ ...d, tests: [...tests, tc] });
        announce(t('tc.saved', { name: tc.name }));
        return id;
      },
      async runTestCases() {
        const p = propsRef.current;
        const d = def();
        const results: TestCaseResult[] = [];
        for (const tc of d.tests ?? []) {
          try {
            const record = await dryRun({ definition: d, input: tc.input, registry: reg(), handlers: p.handlers, samples: p.samples, env: p.env, pins: tc.pins, outcomes: tc.outcomes });
            results.push(checkTestCase(tc, record));
          } catch (e) {
            results.push({ id: tc.id, name: tc.name, pass: false, failures: [e instanceof Error ? e.message : String(e)] });
          }
        }
        ui.set({ testResults: results });
        const failed = results.filter((x) => !x.pass).length;
        announce(failed ? t.n('tc.failedN', failed) : t('tc.allPass', { n: results.length }));
        return results;
      },
      renameTestCase(id, label) {
        if (!guard()) return;
        const d = def();
        store.apply({ ...d, tests: (d.tests ?? []).map((x) => (x.id === id ? { ...x, name: label } : x)) }, { coalesce: `tc:${id}` });
      },
      deleteTestCase(id) {
        if (!guard()) return;
        const d = def();
        const tests = (d.tests ?? []).filter((x) => x.id !== id);
        const { tests: _old, ...rest } = d;
        void _old;
        store.apply(tests.length ? { ...d, tests } : rest);
      },
      cancelTestRun() {
        if (!ui.get().run.running) return;
        runAbort.current?.abort();
        runAbort.current = null;
        const msg = t('run.cancelled');
        ui.set((s) => ({ run: { ...s.run, running: false, error: msg } }));
        announce(msg);
        emit('run:end', null);
      },
      async save(force = false) {
        const p = propsRef.current;
        if (ui.get().saving) return false;
        store.flush();
        const s = store.getState();
        if (!p.onSave) {
          store.markSaved();
          emit('save', s.definition);
          toast(t('save.noHost'));
          return true;
        }
        ui.set({ saving: true });
        // Another definition loaded while this one saved: its result no longer applies (G-06).
        const loads = store.loads;
        const seq = ++saveSeq.current;
        // What was sent is saved; edits made since stay unsaved.
        const saved = (res: Awaited<ReturnType<NonNullable<typeof p.onSave>>>) => {
          store.markSaved(res && 'revision' in res ? (res.revision ?? s.revision) : s.revision, s.definition);
          ui.set({ saveError: null });
          emit('save', s.definition);
          toast(t('save.done'), { tone: 'success' });
        };
        let sent: Promise<Awaited<ReturnType<NonNullable<typeof p.onSave>>>> | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          sent = Promise.resolve(p.onSave(s.definition, { baseRevision: s.revision, force }));
          // A save that never answers mustn't leave Save stuck (G-22).
          const limit = p.saveTimeout ?? 30_000;
          const res = await (limit > 0 && limit < Infinity
            ? Promise.race([
                sent,
                new Promise<never>((_, no) => (timer = setTimeout(() => no(Object.assign(new Error(`onSave didn’t answer within ${limit} ms`), { name: 'SaveTimeoutError' })), limit))),
              ])
            : sent);
          if (store.loads !== loads) return false;
          saved(res);
          return true;
        } catch (e) {
          if (store.loads !== loads) return false;
          const c = e as SaveConflict;
          if (c && c.conflict) {
            ui.set({ overlay: { kind: 'conflict', theirs: c.theirs, revision: c.revision, by: c.by, at: c.at } });
            emit('conflict', c);
          } else {
            const timedOut = (e as Error)?.name === 'SaveTimeoutError';
            // An answer after the timeout still counts, unless another save or definition came since.
            if (timedOut)
              sent?.then(
                (res) => store.loads === loads && saveSeq.current === seq && saved(res),
                () => undefined
              );
            report('save', e);
            // Shown until a save goes through, not just as a toast (G-22).
            ui.set({ saveError: { timedOut } });
            call('onSaveError', p.onSaveError, e, { definition: s.definition, timedOut });
            toast(t('save.failed'), { tone: 'error' });
          }
          return false;
        } finally {
          clearTimeout(timer);
          ui.set({ saving: false });
        }
      },
      async publish(note = '') {
        const p = propsRef.current;
        if (!p.onPublish || !permissionsRef.current.publish) return false;
        store.flush();
        const s = store.getState();
        const loads = store.loads;
        if (s.issues.some((i) => i.level === 'error')) {
          ui.set({ overlay: { kind: 'problems' } });
          return false;
        }
        // Every saved test case must pass first, when the host asks (TST-13).
        if (p.requireTestCases && featuresRef.current.testCases && s.definition.tests?.length) {
          const failed = (await a.runTestCases()).filter((r) => !r.pass).length;
          if (failed) {
            toast(t.n('tc.blocked', failed), { tone: 'error' });
            ui.set({ overlay: null, panel: 'tests' });
            return false;
          }
        }
        // Another definition loaded while the tests ran or this one published: the result no longer applies (G-06).
        if (store.loads !== loads) return false;
        try {
          const res = await p.onPublish(s.definition, { note, baseRevision: s.revision });
          if (store.loads !== loads) return false;
          store.markSaved(res?.revision ?? s.revision, s.definition);
          ui.set({ saveError: null });
          emit('publish', { definition: s.definition, ...(res ?? {}) });
          ui.set((u) => ({ versionsNonce: u.versionsNonce + 1 }));
          return true;
        } catch (e) {
          if (store.loads !== loads) return false;
          report('publish', e);
          toast(t('pub.failed'), { tone: 'error' });
          return false;
        }
      },
      postComment(nodeId, text, replyTo) {
        const me = propsRef.current.collab?.me;
        const body = text.trim();
        if (!me || !body || !collabRef.current) return;
        collabRef.current.comment({ id: `cm${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, nodeId, author: me, text: body, at: new Date().toISOString(), ...(replyTo ? { replyTo } : {}) });
        announce(t('cm.posted'));
      },
      resolveComment(id, resolved = true) {
        const c = ui.get().comments.find((x) => x.id === id);
        if (!c || !collabRef.current) return;
        collabRef.current.comment({ ...c, resolved });
      },
      showField(nodeId, field) {
        a.select(nodeId, { reveal: true });
        ui.set({ inspectorOpen: true, inspectorTab: 'settings', overlay: null, focusField: field ? { nodeId, field, at: Date.now() } : null });
      },
      openPanel(panel: PanelId | null) {
        ui.set((s) => ({ panel: s.panel === panel ? null : panel }));
      },
      toast,
      announce,
      report,
      emit,
      call,
    };
    return a;
  }, [store, ui]); // eslint-disable-line react-hooks/exhaustive-deps

  // Values the memoised actions read at call time.
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const allowedRef = useRef(allowed);
  allowedRef.current = allowed;
  const featuresRef = useRef(features);
  featuresRef.current = features;
  const permissionsRef = useRef(permissions);
  permissionsRef.current = permissions;

  /* -------------------------------- the handle -------------------------------- */

  useImperativeHandle(
    handleRef,
    () => ({
      getDefinition: () => store.getState().definition,
      setDefinition(d, o = {}) {
        // A test run of the old workflow stops with it (G-22).
        runAbort.current?.abort();
        runAbort.current = null;
        store.load(d, { revision: o.revision });
        if (o.sampleInput !== undefined) ui.set({ testInput: o.sampleInput });
        ui.set({ run: { running: false, mode: 'dry', record: null, log: [], error: null }, pins: {}, outcomes: {}, saveError: null });
        requestAnimationFrame(() => actions.fit());
      },
      applyDefinition: (d) => store.apply(d, { select: [] }),
      testRun: (mode) => actions.testRun(mode),
      fit: actions.fit,
      validate: () => (store.flush(), store.getState().issues.map(({ code, level, message, nodeId, field }) => ({ code, level, message, nodeId, field }))),
      select: (id) => actions.select(id, { reveal: true }),
      focus: () => rootRef.current?.querySelector<HTMLElement>('.kwwb-canvas')?.focus(),
      isDirty: () => (store.flush(), store.getState().dirty),
      markSaved: (r) => (store.markSaved(r), ui.set({ saveError: null })),
      setRevision: (r) => store.setRevision(r),
      save: () => actions.save(),
      publish: () => actions.publish(),
      setTestInput: (input) => ui.set({ testInput: input }),
      reloadVersions: () => ui.set((s) => ({ versionsNonce: s.versionsNonce + 1 })),
      undo: actions.undo,
      redo: actions.redo,
      canUndo: () => store.getState().canUndo,
      canRedo: () => store.getState().canRedo,
      getSelection: () => [...store.getState().selection],
      getViewport: () => flow.current?.getViewport() ?? { x: 0, y: 0, zoom: 1 },
      setViewport: (v, o) => void flow.current?.setViewport(v, o),
      addStep: (type, where = {}) => actions.addStep(type, { from: where.after, port: where.port, at: where.at }),
      updateStep(id, patch) {
        const before = store.getState().definition;
        if (before.nodes.some((n) => n.id === id)) actions.updateNode(id, patch);
        return store.getState().definition !== before;
      },
      removeStep: (id) => actions.deleteSteps(Array.isArray(id) ? id : [id]),
      connectionReady({ stepId, field, connection }) {
        const waiting = ui.get().pendingConnection;
        if (waiting?.stepId === stepId && (!field || waiting.field === field)) ui.set({ pendingConnection: null });
        const node = store.getState().definition.nodes.find((n) => n.id === stepId);
        const setting = node && registry.get(node.type)?.settings.find((f) => (field ? f.name === field : f.type === 'connection'));
        if (!node || !setting || setting.type !== 'connection' || !permissions.edit) return false;
        // The field's list loads again from the host, with the new connection (LIB-08).
        connectionsOf(store).forget(String(setting.connection ?? 'http'));
        if (!connection) return true;
        actions.updateSettings(stepId, { ...node.settings, [setting.name]: connection.id }, setting.name);
        actions.toast(t('connf.created', { name: connection.label }), { tone: 'success' });
        return true;
      },
    }),
    [store, ui, actions, registry, permissions, t]
  );

  useEffect(() => {
    if (props.revision !== undefined) store.setRevision(props.revision);
  }, [props.revision, store]);

  // A test run still going when the editor leaves the page stops (G-22).
  useEffect(() => () => runAbort.current?.abort(), []);

  // Co-editing (CNV-20): the session's code loads only when the host turns it on.
  const collab = props.collab;
  const room = collab ? (collab.room ?? store.getState().definition.id) : null;
  useEffect(() => {
    if (!collab || !room) return;
    let on = true;
    let handle: CollabHandle | null = null;
    import('../collab/session')
      .then(({ startCollab }) => startCollab({ store, ui, adapter: collab.adapter, me: collab.me, room }))
      .then(
        (h) => {
          if (!on) return h.stop();
          handle = h;
          collabRef.current = h;
        },
        (e) => report('collab', e)
      );
    return () => {
      on = false;
      handle?.stop();
      collabRef.current = null;
    };
    // Not `t` or the actions: a host re-render mustn't leave and rejoin the room (G-21).
  }, [collab?.adapter, collab?.me.id, room, store, ui]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------------------------- layout ---------------------------------- */

  useSize(rootRef, (size) => {
    if (size !== ui.get().size) ui.set({ size, panel: size === 'xl' ? ui.get().panel : null, inspectorOpen: size === 'xl' || size === 'lg' });
  });

  // The host's props as they are now, under one identity: with it the context changes only when something in it does,
  // so a host re-render doesn't redraw every step (G-19). Parts that read props re-render with their parents anyway.
  const live = useMemo(() => new Proxy({} as WorkflowBuilderProps, { get: (_, k) => (propsRef.current as Record<string | symbol, unknown>)[k] }), []);
  const manifestOf = useCallback((type: string) => registry.get(type), [registry]);
  const ctx: BuilderContextValue = useMemo(
    () => ({ store, ui, registry, t, props: live, permissions, features, readOnly, allowed, actions, manifestOf, rootRef, flow, uid, dir }),
    [store, ui, registry, t, live, permissions, features, readOnly, allowed, actions, manifestOf, uid, dir]
  );
  const theme = useTheme(rootRef, props.theme);

  const height = typeof props.height === 'number' ? `${props.height}px` : (props.height ?? '720px');

  return (
    <BuilderContext.Provider value={ctx}>
      <div
        ref={rootRef}
        className={`kw-root${props.className ? ` ${props.className}` : ''}`}
        dir={dir}
        lang={t.locale}
        data-kw-theme={theme}
        style={props.accent ? ({ '--kw-accent': props.accent } as React.CSSProperties) : undefined}
        data-kw-accent={props.accent ? '' : undefined}
      >
        <Shell height={height} license={<LicenseWatermark status={license} label={t('shared.unlicensed')} />} />
      </div>
    </BuilderContext.Provider>
  );
}

/** Where a step added with no anchor goes: under the lowest step, or the top. */
function nextFreeSpot(d: WorkflowDefinition): { x: number; y: number } {
  if (!d.nodes.length) return { x: ops.NODE_W / 2, y: ops.NODE_H / 2 };
  const low = d.nodes.reduce((a, b) => ((b.y ?? 0) > (a.y ?? 0) ? b : a));
  return { x: (low.x ?? 0) + ops.NODE_W / 2, y: (low.y ?? 0) + ops.ROW + ops.NODE_H / 2 };
}

function Shell({ height, license }: { height: string; license: React.ReactNode }) {
  const { t, ui, actions, store, props, readOnly, features, permissions, rootRef } = useBuilder();
  const panel = useUi((s) => s.panel);
  const collabOn = useUi((s) => s.collab);
  const size = useUi((s) => s.size);
  const inspectorOpen = useUi((s) => s.inspectorOpen);
  const running = useUi((s) => s.run.running);
  const announce = useUi((s) => s.announce);
  const empty = useEditor((s) => !s.definition.nodes.length);
  const narrow = size !== 'xl';

  // Copy, cut and paste go through the browser's clipboard events, which carry the system clipboard, so steps
  // copied in one tab paste in another (G-24). A key with no event after it falls back to the in-page copy.
  const clipKey = useRef<string | null>(null);
  useEffect(() => {
    const onClip = (e: ClipboardEvent) => {
      const active = document.activeElement;
      if (!active || !rootRef.current?.contains(active) || isTyping(active) || textSelected(rootRef.current)) return;
      clipKey.current = null;
      if (readOnly && e.type !== 'copy') return;
      if (e.type === 'paste') actions.paste(e.clipboardData);
      else if (e.type === 'cut') actions.cut(e.clipboardData);
      else if (!actions.copy(e.clipboardData)) return;
      e.preventDefault();
    };
    const types = ['copy', 'cut', 'paste'] as const;
    for (const type of types) document.addEventListener(type, onClip);
    return () => {
      for (const type of types) document.removeEventListener(type, onClip);
    };
  }, [actions, readOnly, rootRef]);

  const onKeyDown = (e: KeyboardEvent) => {
    const mod = isMac() ? e.metaKey : e.ctrlKey;
    const key = e.key.toLowerCase();
    if (e.key === 'Escape') {
      if (ui.get().moving) ui.set({ moving: null });
      else if (ui.get().overlay) ui.set({ overlay: null });
      else if (narrow && (ui.get().panel || ui.get().inspectorOpen)) ui.set({ panel: null, inspectorOpen: false });
      else if (store.getState().selection.length || store.getState().selectedEdge) store.select([]);
      // Nothing of the editor's to close: the host's dialog, say, gets it.
      else return;
      // The editor used it: a host dialog around it stays open (G-23).
      e.stopPropagation();
      return;
    }
    if (mod && key === 'enter') {
      e.preventDefault();
      void actions.testRun();
      return;
    }
    if (mod && key === 's' && props.chrome === 'full') {
      e.preventDefault();
      void actions.save();
      return;
    }
    if (isTyping(e.target)) return;
    // Enter, Delete and Backspace act on the selection from the canvas and the step lists, not from the toolbar,
    // a menu, a dialog or the inspector, where Enter presses the focused button (EMB-29).
    const onCanvas = !(e.target instanceof Element && e.target.closest('.kwwb-toolbar, .kwwb-rail, .kwwb-insp, .kwwb-pop, [role="menu"], [role="dialog"]'));
    if (mod && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) actions.redo();
      else actions.undo();
    } else if (mod && key === 'y') {
      e.preventDefault();
      actions.redo();
    } else if (mod && (key === 'c' || key === 'x' || key === 'v')) {
      // Selected text is the browser's to copy (CNV-16).
      if (textSelected(rootRef.current) || (key !== 'c' && readOnly)) return;
      clipKey.current = key;
      setTimeout(() => {
        if (clipKey.current !== key) return;
        clipKey.current = null;
        if (key === 'c') actions.copy();
        else if (key === 'x') actions.cut();
        else actions.paste();
      });
    } else if (mod && key === 'd' && !readOnly && features.duplicate) {
      e.preventDefault();
      const id = store.getState().selection[0];
      if (id) actions.duplicate(id);
    } else if (mod && key === 'a') {
      if (textSelected(rootRef.current)) return;
      e.preventDefault();
      store.select(store.getState().definition.nodes.map((n) => n.id));
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && !readOnly && onCanvas) {
      const s = store.getState();
      if (s.selection.length) actions.deleteSteps(s.selection);
      else if (s.selectedEdge) actions.deleteEdge(s.selectedEdge);
    } else if (e.key === '?') {
      e.preventDefault();
      ui.set({ overlay: { kind: 'shortcuts' } });
    } else if (e.key === '/' || (mod && key === 'k')) {
      // The command palette: steps on the canvas, commands and step types to add (G-38).
      e.preventDefault();
      ui.set({ overlay: { kind: 'palette' } });
    } else if (e.key === '!' || (e.shiftKey && e.code === 'Digit1')) actions.fit();
    // Zoom from the keys too (CNV-02): + and -, and 0 for 100 %. With Ctrl/⌘ they stay the browser's page zoom.
    else if (!mod && !e.altKey && (e.key === '+' || e.key === '=')) actions.zoomBy(1.2);
    else if (!mod && !e.altKey && (e.key === '-' || e.key === '_')) actions.zoomBy(1 / 1.2);
    else if (!mod && !e.altKey && e.key === '0') actions.zoomTo(1);
    else if (e.key === 'Enter' && !readOnly && onCanvas) {
      const id = store.getState().selection[0];
      if (id) ui.set({ overlay: { kind: 'quickAdd', from: id } });
    }
  };

  const rail: Array<[PanelId, string, string]> = [
    ['add', 'plus', t('rail.steps')],
    ['outline', 'layers', t('rail.outline')],
    ...(features.templates && !readOnly ? ([['templates', 'template', t('rail.templates')]] as Array<[PanelId, string, string]>) : []),
    ...(features.versions ? ([['versions', 'history', t('rail.versions')]] as Array<[PanelId, string, string]>) : []),
    ...(features.testCases && permissions.test && features.testRuns ? ([['tests', 'list-checks', t('rail.tests')]] as Array<[PanelId, string, string]>) : []),
    ...(collabOn ? ([['comments', 'edit', t('rail.comments')]] as Array<[PanelId, string, string]>) : []),
    ...(props.model && features.copilot && !readOnly && permissions.edit ? ([['copilot', 'wand', t('rail.copilot')]] as Array<[PanelId, string, string]>) : []),
    ['settings', 'settings', t('rail.settings')],
  ];

  const cls = [
    'kwwb',
    !narrow && !panel ? 'kwwb-panel-closed' : '',
    narrow && panel ? 'kwwb-panel-open' : '',
    narrow && !panel && inspectorOpen ? 'kwwb-insp-open' : '',
    running ? 'kwwb-running' : '',
    readOnly ? 'kwwb-readonly' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={cls}
      data-size={size}
      data-product="flow"
      data-fill={height === '100%' ? '' : undefined}
      role="region"
      aria-label={t('aria.builder')}
      style={{ ['--kwwb-h' as string]: height }}
      onKeyDown={onKeyDown}
    >
      <Toolbar />
      <Banner />
      <div className="kwwb-body">
        <nav className="kwwb-rail" aria-label={t('aria.panels')}>
          {/* Only tabs in the tab list; the shortcuts button sits beside it (EMB-29). */}
          <div className="kwwb-rail-tabs" role="tablist" aria-label={t('aria.panels')} aria-orientation="vertical">
            {rail.map(([id, icon, label]) => (
              <button
                key={id}
                type="button"
                className={`kwwb-rail-btn${panel === id ? ' is-on' : ''}`}
                role="tab"
                aria-selected={panel === id}
                aria-label={label}
                title={label}
                onClick={() => actions.openPanel(id)}
              >
                <Icon name={icon} />
              </button>
            ))}
          </div>
          <span className="kwwb-rail-space" />
          <button type="button" className="kwwb-rail-btn kwwb-rail-extra" aria-label={t('pal.title')} title={t('pal.title')} aria-keyshortcuts="Control+K Meta+K /" onClick={() => ui.set({ overlay: { kind: 'palette' } })}>
            <Icon name="search" />
          </button>
          <button type="button" className="kwwb-rail-btn kwwb-rail-extra" aria-label={t('rail.shortcuts')} title={t('rail.shortcuts')} onClick={() => ui.set({ overlay: { kind: 'shortcuts' } })}>
            <Icon name="help" />
          </button>
        </nav>
        <aside className="kwwb-panel" aria-label={t('aria.panel')}>
          <div className="kwwb-panel-inner" data-role="panel">
            {/* Opening another panel tries again (G-07). */}
            <Guard area="panel" id={panel ?? undefined} key={panel}>
              {panel === 'add' ? <Library /> : null}
              {/* Only with a lazy panel open: an empty boundary in the server's HTML failed hydration on the first update (G-37). */}
              {panel && panel !== 'add' ? (
                <Later>
                  {panel === 'outline' ? <Outline /> : null}
                  {panel === 'templates' ? <Templates /> : null}
                  {panel === 'versions' ? <Versions /> : null}
                  {panel === 'settings' ? <SettingsPanel /> : null}
                  {panel === 'tests' ? <TestCases /> : null}
                  {panel === 'comments' ? <Comments /> : null}
                  {panel === 'copilot' ? <Copilot /> : null}
                </Later>
              ) : null}
            </Guard>
          </div>
        </aside>
        <div className="kwwb-stage">
          <Canvas />
          {license}
          {props.showRunPanel !== false && permissions.test && features.testRuns && !empty ? <RunPanel /> : null}
        </div>
        {/* Leaving a field ends the typing the checks were waiting on (G-19). */}
        <aside className="kwwb-insp" aria-label={t('aria.insp')} onBlur={() => store.flush()}>
          <Inspector />
        </aside>
        <div className="kwwb-scrim" onClick={() => ui.set({ panel: null, inspectorOpen: false })} />
      </div>
      <Overlays />
      <Toasts />
      <div className="kw-sr-only" aria-live="polite">
        {announce}
      </div>
    </div>
  );
}
