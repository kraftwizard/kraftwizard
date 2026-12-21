/**
 * What the settings fields of one step share: the step, its preview data and
 * template scope, whether it can be edited, the caches for host connections
 * and data sources, and the template inputs the variable picker can insert
 * into. The custom fields are drawn by the forms renderer, so they read this
 * through context rather than props.
 */
import { createContext, useContext, useMemo, useRef, useSyncExternalStore } from 'react';
import { connectionUses, type StepManifest, type StepRegistry, type WorkflowNode } from '@kraftwizard/workflow-core';
import type { Connection } from '../types';
import { useBuilder, useEditor, useUi } from '../context';
import { previewData, scopeFor, type CompletionContext, type PreviewData } from './data';

/** Loads by key once, remembers the result, and tells subscribers when anything settles. */
export class AsyncCache<T> {
  private entries = new Map<string, { status: 'loading' | 'ready' | 'error'; value?: T; error?: unknown }>();
  private listeners = new Set<() => void>();
  private version = 0;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  get(key: string) {
    return this.entries.get(key);
  }
  /** Starts loading `key` unless it is loaded or loading. */
  load(key: string, fn: () => Promise<T> | T, onError?: (e: unknown) => void): void {
    if (this.entries.has(key)) return;
    this.entries.set(key, { status: 'loading' });
    this.bump();
    Promise.resolve()
      .then(fn)
      .then(
        (value) => this.entries.set(key, { status: 'ready', value }),
        (error) => {
          this.entries.set(key, { status: 'error', error });
          onError?.(error);
        }
      )
      .finally(() => this.bump());
  }
  set(key: string, value: T): void {
    this.entries.set(key, { status: 'ready', value });
    this.bump();
  }
  forget(key: string): void {
    if (this.entries.delete(key)) this.bump();
  }
  /** Forgets every failed load, so they are tried again. */
  forgetErrors(): void {
    for (const [k, v] of this.entries) if (v.status === 'error') this.entries.delete(k);
    this.bump();
  }
  private bump() {
    this.version++;
    for (const fn of this.listeners) fn();
  }
}

export function useCache<T>(cache: AsyncCache<T>): number {
  return useSyncExternalStore(cache.subscribe, cache.getVersion, cache.getVersion);
}

/** A template input the variable picker can insert into. */
export interface InsertTarget {
  insert(token: string): void;
}

export interface InspectorShared {
  connections: AsyncCache<import('../types').Connection[]>;
  sources: AsyncCache<Array<{ label: string; value: string }>>;
}

/** Lives as long as the inspector, so switching steps keeps what was loaded. */
export const SharedContext = createContext<InspectorShared | null>(null);

export function useShared(): InspectorShared {
  const v = useContext(SharedContext);
  if (!v) throw new Error('Inspector fields must be rendered inside the inspector.');
  return v;
}

export function useSharedValue(): InspectorShared {
  const { store } = useBuilder();
  const ref = useRef<InspectorShared | null>(null);
  if (!ref.current) ref.current = { connections: connectionsOf(store), sources: new AsyncCache() };
  return ref.current;
}

const connectionLists = new WeakMap<object, AsyncCache<Connection[]>>();
/** The tenant's connections by type, for one editor: shared by the inspector and the canvas, which flags steps whose connection needs re-authorising. */
export function connectionsOf(store: object): AsyncCache<Connection[]> {
  let c = connectionLists.get(store);
  if (!c) connectionLists.set(store, (c = new AsyncCache()));
  return c;
}

/**
 * The kinds of connection a step's settings pick, with the IDs they hold, as
 * `connectionUses` finds them. A connection setting that names no
 * kind lists HTTP connections, as its picker does.
 */
export const connectionsUsed = (node: WorkflowNode, registry: StepRegistry) => connectionUses({ nodes: [node] }, registry).map((u) => ({ type: u.type ?? 'http', id: u.connectionId }));

/** The label of a connection this step uses that needs re-authorising, once its list has loaded. */
export function reauthOf(node: WorkflowNode, registry: StepRegistry, cache: AsyncCache<Connection[]>): string | null {
  for (const u of connectionsUsed(node, registry)) {
    const c = cache.get(u.type)?.value?.find((x) => x.id === u.id);
    if (c?.status === 'needs_reauth') return c.label;
  }
  return null;
}

export interface StepContextValue {
  node: WorkflowNode;
  manifest: StepManifest | undefined;
  /** Not editable: read-only editor, or a test run in progress. */
  locked: boolean;
  data: PreviewData;
  scope: Record<string, unknown>;
  completion: CompletionContext;
  /** Template inputs in the order they mounted, and the one focused last, which the variable picker inserts into. */
  targets: { last: InsertTarget | null; all: Set<InsertTarget> };
}

export const StepContext = createContext<StepContextValue | null>(null);

export function useStep(): StepContextValue {
  const v = useContext(StepContext);
  if (!v) throw new Error('Inspector fields must be rendered inside the inspector.');
  return v;
}

/** The preview data every part of the inspector reads, recomputed when its sources change. */
export function usePreviewData(): PreviewData {
  const { registry, props } = useBuilder();
  const definition = useEditor((s) => s.definition);
  const record = useUi((s) => s.run.record);
  const pins = useUi((s) => s.pins);
  const testInput = useUi((s) => s.testInput);
  return useMemo(
    () => previewData({ definition, registry, record, pins, testInput: testInput ?? props.sampleInput, env: props.env, secrets: props.secrets, formSchema: props.formSchema }),
    [definition, registry, record, pins, testInput, props.sampleInput, props.env, props.secrets, props.formSchema]
  );
}

/** The step context for one node. */
export function useStepValue(node: WorkflowNode, manifest: StepManifest | undefined, locked: boolean): StepContextValue {
  const { registry, props, t } = useBuilder();
  const definition = useEditor((s) => s.definition);
  const data = usePreviewData();
  const targets = useRef<StepContextValue['targets']>({ last: null, all: new Set() }).current;
  return useMemo(() => {
    const scope = scopeFor(definition, node.id, data);
    const completion: CompletionContext = { definition, registry, nodeId: node.id, data, secrets: props.secrets ?? [], formSchema: props.formSchema, t };
    return { node, manifest, locked, data, scope, completion, targets };
  }, [definition, node, manifest, locked, data, registry, props.secrets, props.formSchema, t, targets]);
}
