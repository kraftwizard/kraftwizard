/**
 * The editor's canvas, read-only, drawing one run: the definition of the
 * version the run started on, with each step's status and timing and the path
 * the run took (all from `ui.run.record`, as the canvas already draws test
 * runs). It builds the same context `<WorkflowBuilder>` does, with editing
 * switched off and every editing action a no-op, so `<Canvas />` is reused
 * as it is.
 */
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import { motion } from '../ui/layout';
import { createStepRegistry, type RunRecord, type StepRegistry, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { EditorStore, type EditorIssue } from '../editor/store';
import { NODE_H, NODE_W } from '../editor/operations';
import type { Translate } from '../i18n';
import { BuilderContext, DEFAULT_FEATURES, Store, type BuilderActions, type BuilderContextValue, type UiState } from '../builder/context';
import type { Features, Permissions, WorkflowBuilderProps } from '../builder/types';

/** A definition store without validation: a run's version is what it is, and problem markers would only distract. */
class RunStore extends EditorStore {
  check(): EditorIssue[] {
    return [];
  }
}

const NO_FEATURES: Features = Object.fromEntries(Object.keys(DEFAULT_FEATURES).map((k) => [k, false])) as unknown as Features;
// The canvas shows a run, so it may; the inspector checks viewRuns itself (EMB-07).
const READ_ONLY: Permissions = { edit: false, test: false, publish: false, actOnRuns: false, viewRuns: true };

export const EMPTY_DEFINITION: WorkflowDefinition = { id: 'wf_run', schemaVersion: 1, name: '', nodes: [], edges: [] };

export function initialUi(record: RunRecord | null): UiState {
  return {
    panel: null,
    inspectorOpen: false,
    inspectorTab: 'settings',
    focusField: null,
    overlay: null,
    toasts: [],
    run: { running: false, mode: record?.testMode === 'live' ? 'live' : 'dry', record, log: [], error: null },
    runPanelOpen: false,
    testMode: 'dry',
    liveConfirmed: false,
    testInput: null,
    pins: {},
    outcomes: {},
    size: 'xl',
    zoom: 1,
    saving: false,
    saveError: null,
    viewing: null,
    versionsNonce: 0,
    announce: '',
    breakpoints: [],
    testResults: null,
    diff: null,
    collab: false,
    peers: [],
    comments: [],
  };
}

export interface RunContextOptions {
  definition: WorkflowDefinition | null | undefined;
  record: RunRecord | null;
  t: Translate;
  registry?: StepRegistry;
  /** Steps selected on the canvas (by a click or `select`). */
  onSelect?: (stepId: string | null) => void;
  onError?: (error: { area: string; error: unknown }) => void;
  wheel?: 'page' | 'pan';
  uid: string;
  rootRef: React.RefObject<HTMLDivElement | null>;
  dir?: 'ltr' | 'rtl';
}

/** The read-only builder context for one run. Stores are created once; the definition and record follow the options. */
export function useRunContext(o: RunContextOptions): BuilderContextValue {
  const optsRef = useRef(o);
  optsRef.current = o;
  const registry = useMemo(() => o.registry ?? createStepRegistry(), [o.registry]);
  const flow = useRef<ReactFlowInstance | null>(null);

  const storeRef = useRef<EditorStore | null>(null);
  if (!storeRef.current) storeRef.current = new RunStore(o.definition ?? EMPTY_DEFINITION, { registry });
  const store = storeRef.current;

  const uiRef = useRef<Store<UiState> | null>(null);
  if (!uiRef.current) uiRef.current = new Store<UiState>(initialUi(o.record));
  const ui = uiRef.current;

  // A new definition (another version): load it, keeping the selected step if it is still there, and fit.
  const loadedDef = useRef(o.definition);
  useEffect(() => {
    if (!o.definition || o.definition === loadedDef.current) return;
    loadedDef.current = o.definition;
    const sel = store.getState().selection;
    store.load(o.definition);
    const ids = new Set(store.getState().definition.nodes.map((n) => n.id));
    const keep = sel.filter((id) => ids.has(id));
    if (keep.length) store.select(keep);
    requestAnimationFrame(() => flow.current?.fitView({ padding: 0.2, maxZoom: 1 }));
  }, [o.definition, store]);

  useEffect(() => {
    if (ui.get().run.record !== o.record) ui.set((s) => ({ run: { ...s.run, record: o.record, mode: o.record?.testMode === 'live' ? 'live' : 'dry' } }));
  }, [o.record, ui]);

  const actions = useMemo<BuilderActions>(() => {
    const report = (area: string, error: unknown) => {
      const onError = optsRef.current.onError;
      if (onError) {
        try {
          onError({ area, error });
        } catch {
          // A logger that throws must not break the inspector.
        }
      } else console.error(`[KraftWizard] ${area}:`, error);
    };
    function call<A extends unknown[], R>(area: string, fn: ((...args: A) => R) | undefined, ...args: A): R | undefined {
      if (!fn) return undefined;
      try {
        return fn(...args);
      } catch (e) {
        report(area, e);
        return undefined;
      }
    }
    const noop = () => undefined;
    return {
      select(id, opt = {}) {
        store.select(id ? [id] : []);
        if (id && opt.reveal && flow.current) {
          const n = store.getState().definition.nodes.find((x) => x.id === id);
          if (n) flow.current.setCenter((n.x ?? 0) + NODE_W / 2, (n.y ?? 0) + NODE_H / 2, { zoom: flow.current.getZoom(), duration: motion(300) });
        }
        call('onSelect', optsRef.current.onSelect, id);
      },
      addStep: () => null,
      connect: () => false,
      deleteEdge: noop,
      deleteSteps: noop,
      duplicate: noop,
      updateNode: noop,
      updateSettings: noop,
      updateWorkflow: noop,
      moveNodes: noop,
      addNote: () => null,
      toggleBreakpoint: noop,
      postComment: noop,
      resolveComment: noop,
      continueTestRun: async () => null,
      saveTestCase: () => null,
      runTestCases: async () => [],
      renameTestCase: noop,
      deleteTestCase: noop,
      updateNote: noop,
      deleteNote: noop,
      groupSteps: noop,
      updateGroup: noop,
      ungroup: noop,
      copy: () => false,
      cut: noop,
      paste: noop,
      tidy: noop,
      undo: noop,
      redo: noop,
      fit: () => void flow.current?.fitView({ padding: 0.2, maxZoom: 1, duration: motion(300) }),
      zoomBy: (f) => void flow.current?.zoomTo(Math.min(2, Math.max(0.25, (flow.current?.getZoom() ?? 1) * f)), { duration: motion(150) }),
      zoomTo: (z) => void flow.current?.zoomTo(z, { duration: motion(150) }),
      testRun: async () => null,
      cancelTestRun: noop,
      save: async () => false,
      publish: async () => false,
      showField: (nodeId) => {
        store.select([nodeId]);
        call('onSelect', optsRef.current.onSelect, nodeId);
      },
      openPanel: noop,
      toast: noop,
      announce: (message) => ui.set({ announce: message }),
      report,
      emit: noop,
      call,
    };
  }, [store, ui]);

  // The canvas reports clicks through `props.onSelect`; route them to the same place as `actions.select`.
  const props = useMemo<WorkflowBuilderProps>(
    () => ({
      readOnly: true,
      registry,
      wheel: o.wheel,
      permissions: READ_ONLY,
      onSelect: (id) => optsRef.current.onSelect?.(id),
    }),
    [registry, o.wheel]
  );

  return {
    store,
    ui,
    registry,
    t: o.t,
    props,
    permissions: READ_ONLY,
    features: NO_FEATURES,
    readOnly: true,
    allowed: null,
    actions,
    manifestOf: (type) => registry.get(type),
    rootRef: o.rootRef,
    flow,
    uid: o.uid,
    dir: o.dir ?? 'ltr',
  };
}

/** Provides a run's read-only context to `<Canvas />` and the inspector's parts. */
export function RunContextProvider({ value, children }: { value: BuilderContextValue; children: ReactNode }) {
  return <BuilderContext.Provider value={value}>{children}</BuilderContext.Provider>;
}
