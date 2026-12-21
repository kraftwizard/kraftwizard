/**
 * What every part of the editor reads: the editor store (the definition and
 * its history), the UI store (panels, test runs, pins), the step registry,
 * translations, the host's options, and the actions that change things.
 * Parts take what they need with `useBuilder()` and subscribe to slices with
 * `useEditor(selector)` / `useUi(selector)`.
 */
import { createContext, useContext, useRef, useSyncExternalStore } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import type { CanvasGroup, CanvasNote, RunRecord, StepManifest, StepRegistry, TestCaseResult, WorkflowDefinition, WorkflowEdge, WorkflowNode } from '@kraftwizard/workflow-core';
import type { EditorIssue, EditorState, EditorStore } from '../editor/store';
import type { Translate } from '../i18n';
import type { Collaborator, Features, Permissions, WorkflowBuilderProps, BuilderEventName, VersionInfo, WorkflowComment } from './types';

/* --------------------------------- UI store --------------------------------- */

export type PanelId = 'add' | 'outline' | 'templates' | 'versions' | 'settings' | 'tests' | 'comments' | 'copilot';
export type InspectorTab = 'settings' | 'io';
export type Overlay =
  | null
  | { kind: 'problems' }
  | { kind: 'shortcuts' }
  | { kind: 'testInput' }
  | { kind: 'outcomes' }
  | { kind: 'liveConfirm'; resolve: (ok: boolean) => void }
  | { kind: 'publish' }
  | { kind: 'conflict'; theirs?: WorkflowDefinition; revision?: string | number; by?: string; at?: string }
  | { kind: 'import' }
  | { kind: 'diff'; from: VersionInfo; versions: VersionInfo[] }
  | { kind: 'export' }
  | { kind: 'connectTo'; from: string; port: string }
  // The command palette, and naming a selection to save as a snippet (G-38).
  | { kind: 'palette' }
  | { kind: 'snippet' }
  // The editor's own New connection dialog (CON-03), for a step's connection setting.
  | { kind: 'connection'; type: string; stepId: string; field: string; reconnect?: string }
  | { kind: 'quickAdd'; from?: string; port?: string; edgeId?: string; at?: { x: number; y: number }; branch?: boolean };

export interface Toast {
  id: number;
  message: string;
  tone?: 'info' | 'success' | 'error';
  action?: { label: string; run: () => void };
}

export interface TestRunState {
  running: boolean;
  mode: 'dry' | 'live';
  record: RunRecord | null;
  /** Step IDs in the order they ran, for the log. */
  log: Array<{ nodeId: string; status: string; at: number; message?: string; /** An error's code. */ code?: string; /** A retry's wait in ms, and the field an error is about. */ wait?: number; field?: string }>;
  error: string | null;
  /** The code of the error that stopped the run from starting, such as `input.invalid`. */
  errorCode?: string;
  /** "Test this step": the step the run stops after. */
  only?: string | null;
  /** The step a paused test run waits before, at a breakpoint. */
  pausedAt?: string | null;
}

export interface UiState {
  panel: PanelId | null;
  inspectorOpen: boolean;
  inspectorTab: InspectorTab;
  /** A settings field to scroll to and focus, from "Show" in the problems list. */
  focusField: { nodeId: string; field: string; at: number } | null;
  overlay: Overlay;
  toasts: Toast[];
  run: TestRunState;
  runPanelOpen: boolean;
  testMode: 'dry' | 'live';
  liveConfirmed: boolean;
  testInput: unknown;
  pins: Record<string, unknown>;
  outcomes: Record<string, string>;
  /** The size class of the editor, from its own width: xl ≥ 1180, lg ≥ 900, md ≥ 640, sm. */
  size: 'xl' | 'lg' | 'md' | 'sm';
  zoom: number;
  saving: boolean;
  /** The last save failed or timed out; cleared by the next one that goes through. */
  saveError: { timedOut: boolean } | null;
  /** A version opened read-only from the Versions panel. */
  viewing: VersionInfo | null;
  versionsNonce: number;
  /** Polite announcements for screen readers. */
  announce: string;
  /** The step or note being moved without dragging: the next click on the canvas puts it there. */
  moving?: string | null;
  /** A connection setting waiting for a sign-in that left the page, until `connectionReady`. */
  pendingConnection?: { stepId: string; field: string } | null;
  /** Steps test runs pause before. */
  breakpoints: string[];
  /** Co-editing: whether a session is on, who else is here and what they've selected, and the comments. */
  collab: boolean;
  peers: Array<{ client: string; user: Collaborator; selection: string[]; at: number }>;
  comments: WorkflowComment[];
  /** A comparison shown on the canvas: the version, and the steps added and changed since, and those removed, by name. */
  diff: { label: string; added: string[]; changed: string[]; removed: string[] } | null;
  /** How the saved test cases went last time they ran. */
  testResults: TestCaseResult[] | null;
}

export class Store<T> {
  private listeners = new Set<() => void>();
  constructor(private state: T) {}
  get = (): T => this.state;
  set = (patch: Partial<T> | ((s: T) => Partial<T>)): void => {
    const p = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = { ...this.state, ...p };
    for (const fn of this.listeners) fn();
  };
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
}

/* ---------------------------------- actions --------------------------------- */

export interface BuilderActions {
  select(id: string | null, options?: { additive?: boolean; reveal?: boolean }): void;
  /** Adds a step: after `from` (on `port`), into `edgeId`, or at a canvas point. Returns the new ID. */
  addStep(type: string, where?: { from?: string; port?: string; edgeId?: string; at?: { x: number; y: number }; branch?: boolean }): string | null;
  connect(from: string, port: string, to: string): boolean;
  deleteEdge(edgeId: string): void;
  deleteSteps(ids: string[]): void;
  duplicate(id: string): void;
  updateNode(id: string, patch: Partial<WorkflowNode>, coalesce?: string): void;
  updateSettings(id: string, settings: Record<string, unknown>, coalesce?: string): void;
  updateWorkflow(patch: Partial<WorkflowDefinition>, coalesce?: string): void;
  moveNodes(positions: Array<{ id: string; x: number; y: number }>): void;
  /** Sticky notes and groups. `addNote` returns the new note's ID. */
  addNote(at?: { x: number; y: number }): string | null;
  updateNote(id: string, patch: Partial<Omit<CanvasNote, 'id'>>, coalesce?: string): void;
  deleteNote(id: string): void;
  groupSteps(ids: string[]): void;
  updateGroup(id: string, patch: Partial<Omit<CanvasGroup, 'id'>>, coalesce?: string): void;
  ungroup(id: string): void;
  /** Copies the selection; into a clipboard event's data when there is one. True when there was something to copy. */
  copy(data?: DataTransfer | null): boolean;
  cut(data?: DataTransfer | null): void;
  /** Pastes from a clipboard event's data, else the system clipboard, else the in-page copy. */
  paste(data?: DataTransfer | null): void;
  tidy(): void;
  undo(): void;
  redo(): void;
  fit(): void;
  zoomBy(factor: number): void;
  zoomTo(zoom: number): void;
  testRun(mode?: 'dry' | 'live', options?: { only?: string }): Promise<RunRecord | null>;
  cancelTestRun(): void;
  /** Breakpoints: pause test runs before a step; continue or stop a paused one. */
  toggleBreakpoint(id: string): void;
  continueTestRun(stop?: boolean): Promise<RunRecord | null>;
  /** Saved test cases: save the last test run as one, run them all, rename or delete one. */
  saveTestCase(): string | null;
  runTestCases(): Promise<TestCaseResult[]>;
  renameTestCase(id: string, name: string): void;
  deleteTestCase(id: string): void;
  /** Comments: post one on a step (or the workflow), as a reply, or resolve one. */
  postComment(nodeId: string | null, text: string, replyTo?: string): void;
  resolveComment(id: string, resolved?: boolean): void;
  save(force?: boolean): Promise<boolean>;
  publish(note?: string): Promise<boolean>;
  showField(nodeId: string, field?: string): void;
  openPanel(panel: PanelId | null): void;
  toast(message: string, options?: Omit<Toast, 'id' | 'message'>): void;
  announce(message: string): void;
  /** Reports a host callback that threw, or a part of the editor that failed (`id`: which), without breaking the editor. */
  report(area: string, error: unknown, id?: string): void;
  emit(name: BuilderEventName, payload: unknown): void;
  /** Calls a host callback, catching anything it throws. */
  call<A extends unknown[], R>(area: string, fn: ((...args: A) => R) | undefined, ...args: A): R | undefined;
}

/* ---------------------------------- context --------------------------------- */

export interface BuilderContextValue {
  store: EditorStore;
  ui: Store<UiState>;
  registry: StepRegistry;
  t: Translate;
  props: WorkflowBuilderProps;
  permissions: Permissions;
  features: Features;
  readOnly: boolean;
  /** Step types this account may use, or null for all. */
  allowed: Set<string> | null;
  actions: BuilderActions;
  /** The manifest for a step, or a stand-in for an unknown type. */
  manifestOf(type: string): StepManifest | undefined;
  /** The outer `.kw-root` element, for portals that must stay inside the scoped styles. */
  rootRef: React.RefObject<HTMLDivElement | null>;
  /** The canvas, once React Flow has mounted. */
  flow: React.MutableRefObject<ReactFlowInstance | null>;
  uid: string;
  /** Text direction of the UI; the canvas geometry doesn't mirror. */
  dir: 'ltr' | 'rtl';
}

export const BuilderContext = createContext<BuilderContextValue | null>(null);

/** What a variable dragged from the variable picker carries: the `{{ }}` token to drop on a setting. */
export const VAR_MIME = 'application/x-kraftwizard-var';

export function useBuilder(): BuilderContextValue {
  const v = useContext(BuilderContext);
  if (!v) throw new Error('This component must be used inside <WorkflowBuilder>.');
  return v;
}

/** A slice of the editor state; re-renders only when the slice changes (by `Object.is`). */
export function useEditor<T>(selector: (s: EditorState) => T): T {
  const { store } = useBuilder();
  return useSelector(store.subscribe, store.getState, selector);
}

export function useUi<T>(selector: (s: UiState) => T): T {
  const { ui } = useBuilder();
  return useSelector(ui.subscribe, ui.get, selector);
}

function useSelector<S, T>(subscribe: (fn: () => void) => () => void, get: () => S, selector: (s: S) => T): T {
  // Cache by state identity so the snapshot is stable between store changes.
  const cache = useRef<{ s: S; v: T } | null>(null);
  const snap = () => {
    const s = get();
    if (cache.current && cache.current.s === s) return cache.current.v;
    const v = selector(s);
    if (cache.current && Object.is(cache.current.v, v)) {
      cache.current = { s, v: cache.current.v };
      return cache.current.v;
    }
    cache.current = { s, v };
    return v;
  };
  return useSyncExternalStore(subscribe, snap, snap);
}

/**
 * `value`, or the last one while it has the same entries, so an inline
 * object from the host (`messages`, `features`) isn't a change.
 */
export function useStable<T>(value: T): T {
  const ref = useRef(value);
  const a = ref.current as Record<string, unknown> | null | undefined;
  const b = value as Record<string, unknown> | null | undefined;
  const same = a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => Object.is(a[k], b[k])));
  if (!same) ref.current = value;
  return ref.current;
}

/* ---------------------------------- indexes --------------------------------- */

// Worked out once per check or per change to the connections, not once per step, so a big workflow isn't O(n²) (G-19).
const errorIndex = new WeakMap<EditorIssue[], Map<string, EditorIssue[]>>();
const portIndex = new WeakMap<WorkflowEdge[], Map<string, string>>();

/** Each step's errors. */
export function errorsByStep(issues: EditorIssue[]): Map<string, EditorIssue[]> {
  let m = errorIndex.get(issues);
  if (!m) {
    m = new Map();
    for (const i of issues) if (i.nodeId && i.level === 'error') (m.get(i.nodeId) ?? m.set(i.nodeId, []).get(i.nodeId)!).push(i);
    errorIndex.set(issues, m);
  }
  return m;
}

/** The output ports each step's connections leave from, as `|out|error|`. */
export function usedPorts(edges: WorkflowEdge[]): Map<string, string> {
  let m = portIndex.get(edges);
  if (!m) {
    m = new Map();
    for (const e of edges) m.set(e.from, `${m.get(e.from) ?? '|'}${e.port ?? 'out'}|`);
    portIndex.set(edges, m);
  }
  return m;
}

export const DEFAULT_PERMISSIONS: Permissions = { edit: true, test: true, publish: true, actOnRuns: true, viewRuns: true };
export const DEFAULT_FEATURES: Features = {
  liveTestRuns: true,
  versions: true,
  templates: true,
  importExport: true,
  copyPaste: true,
  autoLayout: true,
  duplicate: true,
  delete: true,
  testRuns: true,
  notes: true,
  breakpoints: true,
  testCases: true,
  copilot: true,
};

/** Expands groups (`Triggers`) in an allowlist to step types. */
export function resolveAllowed(registry: StepRegistry, list: readonly string[] | null | undefined): Set<string> | null {
  if (!list) return null;
  return new Set(registry.allowedTypes(list));
}
