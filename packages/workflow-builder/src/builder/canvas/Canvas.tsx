/**
 * The canvas: React Flow drawing the definition's steps and connections.
 * The definition in the editor store is the source of truth; React Flow gets
 * nodes and edges derived from it, plus positions while a drag is under way,
 * and every change goes back through the store's actions as one undo step.
 * React Flow's attribution stays on (Q8).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type DragEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  MarkerType,
  MiniMap,
  ReactFlow,
  ViewportPortal,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type NodeProps,
  type OnSelectionChangeParams,
  type Viewport,
} from '@xyflow/react';
import { indexGraph, isLoopType, loopBody, loopOf, portOf, portsOf, topoOrder, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { errorsByStep, useBuilder, useEditor, useUi } from '../context';
import { colorOf } from '../steps';
import { useMac } from '../../ui/layout';
import { NODE_H, NODE_W } from '../../editor/operations';
import { StepNode, type StepFlowNode } from './StepNode';
import { StepEdge, type StepFlowEdge } from './StepEdge';
import { EmptyState } from './EmptyState';
import { NoteNode, NOTE_PREFIX, type NoteFlowNode } from './NoteNode';
import { useShownDefinition } from '../useShown';
import { Guard } from '../Guard';
import { connectionsOf, reauthOf, useCache } from '../inspector/state';

/** A step or note behind its own error boundary, so one that throws doesn't take the canvas with it. */
const guarded = <P extends NodeProps>(C: ComponentType<P>) =>
  function Guarded(p: P) {
    return (
      <Guard area="node" id={p.id}>
        <C {...p} />
      </Guard>
    );
  };
const nodeTypes = { step: guarded(StepNode), note: guarded(NoteNode) };
type CanvasNode = StepFlowNode | NoteFlowNode;
const isNote = (id: string) => id.startsWith(NOTE_PREFIX);
const edgeTypes = { step: StepEdge };
export const STEP_MIME = 'application/x-kraftwizard-step';
/** Above this many steps only those in view are drawn; below it every one is, so Tab reaches them all. */
const VISIBLE_ONLY = 100;

/** Each step's accessible name and the role description steps announce, in the editor's language. */
interface Spoken {
  label(id: string): string;
  /** One object while the language stays, so an unchanged step's node stays the same. */
  attrs: { 'aria-roledescription': string };
}

type Flow = CanvasNode | StepFlowEdge;
const same = (a: Flow, b: Flow) => {
  const [x, y] = [a, b] as Array<{ selected?: boolean; ariaLabel?: string; draggable?: boolean; domAttributes?: unknown; data?: { taken?: boolean; dim?: boolean } }>;
  return (
    x.selected === y.selected && x.ariaLabel === y.ariaLabel && x.draggable === y.draggable && x.domAttributes === y.domAttributes && x.data?.taken === y.data?.taken && x.data?.dim === y.data?.dim
  );
};

/**
 * A canvas node that hasn't changed keeps its object, so React Flow and the
 * step's memo skip it: a keystroke in one step redraws that step.
 */
function kept<N extends Flow>(cache: WeakMap<object, Flow>, key: object, next: N): N {
  const prev = cache.get(key) as N | undefined;
  if (prev && same(prev, next)) return prev;
  cache.set(key, next);
  return next;
}

/** React Flow's copy of each node, where it has one of the node as it is now; otherwise the node. */
function keep(cur: CanvasNode[], derived: CanvasNode[]): CanvasNode[] {
  const now = new Map(cur.map((n) => [n.id, n]));
  return derived.map((n) => (now.get(n.id)?.data === n.data ? now.get(n.id)! : n));
}

function toNodes(def: WorkflowDefinition, selection: string[], editable: boolean, spoken: Spoken, cache: WeakMap<object, Flow>): CanvasNode[] {
  const sel = new Set(selection);
  // Notes sit under the steps, move like them, and never connect (CNV-19).
  const notes: NoteFlowNode[] = (def.layout?.notes ?? []).map((n) =>
    kept(cache, n, {
      id: `${NOTE_PREFIX}${n.id}`,
      type: 'note',
      position: { x: n.x, y: n.y },
      data: { note: n },
      width: n.width ?? 220,
      height: n.height ?? 120,
      zIndex: -1,
      selectable: false,
      connectable: false,
      draggable: editable,
      ariaLabel: undefined,
    } as NoteFlowNode)
  );
  return [
    ...notes,
    ...def.nodes.map((n) =>
      kept(cache, n, {
        id: n.id,
        type: 'step' as const,
        position: { x: n.x ?? 0, y: n.y ?? 0 },
        data: { node: n },
        selected: sel.has(n.id),
        width: NODE_W,
        height: NODE_H,
        ariaLabel: spoken.label(n.id),
        domAttributes: spoken.attrs,
      } as StepFlowNode)
    ),
  ];
}

/** Groups: a labelled frame around their steps that follows them, with a name to edit and a way to ungroup. */
function Groups({ definition, editable }: { definition: WorkflowDefinition; editable: boolean }) {
  const { t, actions, dir } = useBuilder();
  const frames = useMemo(() => {
    const byId = new Map(definition.nodes.map((n) => [n.id, n]));
    return (definition.layout?.groups ?? [])
      .map((g) => {
        const ns = g.nodes.map((id) => byId.get(id)).filter((n): n is NonNullable<typeof n> => !!n);
        if (!ns.length) return null;
        const xs = ns.map((n) => n.x ?? 0);
        const ys = ns.map((n) => n.y ?? 0);
        const pad = 30;
        return { g, left: Math.min(...xs) - pad, top: Math.min(...ys) - pad - 22, width: Math.max(...xs) - Math.min(...xs) + NODE_W + pad * 2, height: Math.max(...ys) - Math.min(...ys) + NODE_H + pad * 2 + 22 };
      })
      .filter((f): f is NonNullable<typeof f> => !!f);
  }, [definition]);
  if (!frames.length) return null;
  return (
    <ViewportPortal>
      <div className="kwwb-groups">
        {frames.map(({ g, ...box }) => (
          <div key={g.id} className={`kwwb-group is-${g.color ?? 'blue'}`} style={box} role="group" aria-label={t('group.aria', { name: g.label })}>
            <div className="kwwb-group-head" dir={dir}>
              <input
                className="kwwb-group-label nodrag"
                value={g.label}
                aria-label={t('group.name')}
                readOnly={!editable}
                onChange={(e) => actions.updateGroup(g.id, { label: e.target.value }, 'label')}
              />
              {editable ? (
                <button type="button" className="kwwb-group-x" aria-label={t('group.ungroup', { name: g.label })} onClick={() => actions.ungroup(g.id)}>
                  <Icon name="x" className="kw-i-xs" />
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </ViewportPortal>
  );
}

function Frames({ definition }: { definition: WorkflowDefinition }) {
  const { t, dir } = useBuilder();
  const frames = useMemo(() => {
    const index = indexGraph(definition);
    return definition.nodes
      .filter((n) => isLoopType(n.type))
      .map((loop) => {
        const body = [...loopBody(definition, loop.id, index)].map((id) => index.byId.get(id)!).filter(Boolean);
        if (!body.length) return null;
        const xs = body.map((n) => n.x ?? 0);
        const ys = body.map((n) => n.y ?? 0);
        const pad = 22;
        return {
          id: loop.id,
          name: loop.name ?? loop.id,
          left: Math.min(...xs) - pad,
          top: Math.min(...ys) - pad - 8,
          width: Math.max(...xs) - Math.min(...xs) + NODE_W + pad * 2,
          height: Math.max(...ys) - Math.min(...ys) + NODE_H + pad * 2 + 8,
        };
      })
      .filter((f): f is NonNullable<typeof f> => !!f);
  }, [definition]);
  if (!frames.length) return null;
  return (
    <ViewportPortal>
      <div className="kwwb-frames" aria-hidden="true">
        {frames.map((f) => (
          <div key={f.id} className="kwwb-frame" style={{ left: f.left, top: f.top, width: f.width, height: f.height }}>
            <span className="kwwb-frame-label" dir={dir}>
              <Icon name="repeat" className="kw-i-xs" />
              {t('frame.label', { name: f.name })}
            </span>
          </div>
        ))}
      </div>
    </ViewportPortal>
  );
}

/** The comparison shown on the canvas: what changed since a version, and a way out. */
function Comparing() {
  const { t, ui } = useBuilder();
  const diff = useUi((s) => s.diff);
  if (!diff) return null;
  return (
    <div className="kwwb-comparing" role="status">
      <span>{t('diff.banner', { v: diff.label, a: diff.added.length, c: diff.changed.length, r: diff.removed.length })}</span>
      {diff.removed.length ? <small>{t('diff.removedList', { names: diff.removed.join(', ') }, 'Removed: {names}')}</small> : null}
      <button type="button" className="kw-btn kw-btn-sm" onClick={() => ui.set({ diff: null })}>
        {t('diff.stop')}
      </button>
    </div>
  );
}

/** While a step or note is being moved without dragging: what to do next, and how to stop. */
function Moving() {
  const { t, ui } = useBuilder();
  const moving = useUi((s) => s.moving);
  const nodes = useEditor((s) => s.definition.nodes);
  const name = moving ? (nodes.find((n) => n.id === moving)?.name ?? null) : null;
  if (!moving) return null;
  return (
    <div className="kwwb-comparing" role="status">
      <span>{t('move.hint', { name: name ?? t('note.aria') }, 'Click where “{name}” should go. Escape cancels.')}</span>
      <button type="button" className="kw-btn kw-btn-sm" onClick={() => ui.set({ moving: null })}>
        {t('shared.cancel')}
      </button>
    </div>
  );
}

export function Canvas() {
  const { t, store, ui, actions, readOnly, flow, props, manifestOf, dir, rootRef, registry } = useBuilder();
  const definition = useShownDefinition();
  const mac = useMac();
  const selection = useEditor((s) => s.selection);
  const selectedEdge = useEditor((s) => s.selectedEdge);
  const running = useUi((s) => s.run.running);
  const record = useUi((s) => s.run.record);
  const size = useUi((s) => s.size);

  const editable = !readOnly && !running;
  const issues = useEditor((s) => s.issues);
  const viewing = useUi((s) => s.viewing);
  // What a screen reader says for a step: its name and type, its problems and how it last ran (EMB-29).
  const byId = useMemo(() => new Map(definition.nodes.map((n) => [n.id, n])), [definition.nodes]);
  const conns = connectionsOf(store);
  const connsSeen = useCache(conns);
  const attrs = useMemo(() => ({ 'aria-roledescription': t('a11y.step') }), [t]);
  const spoken = useMemo<Spoken>(() => {
    const errorsOf = errorsByStep(issues);
    // Where each step sits (EMB-27): its place in run order, and the branch it's on.
    const index = indexGraph(definition);
    let order: string[] = [];
    try {
      order = topoOrder(definition, index).filter((id) => index.in.get(id)?.length || manifestOf(index.byId.get(id)!.type)?.trigger);
    } catch {
      order = [];
    }
    // Worked out once per change, not once per step, so a big workflow isn't O(n²) (G-19).
    const place = new Map(order.map((id, i) => [id, i]));
    const loops = definition.nodes.some((n) => isLoopType(n.type));
    const where = (id: string) => {
      const at = place.get(id) ?? -1;
      if (at < 0) return [t('outline.loose')];
      const out = [t('node.ariaPos', { n: at + 1, total: order.length })];
      const e = index.in.get(id)?.find((x) => portOf(x) !== 'out');
      const from = e && byId.get(e.from);
      const fm = from && manifestOf(from.type);
      const port = fm && portsOf(fm, from.settings).find((p) => p.id === portOf(e));
      if (port) out.push(t('node.ariaBranch', { branch: t(`port.${fm.type}.${port.id}`, null, t(`port.${port.id}`, null, port.label ?? port.id)), parent: from.name ?? fm.label }));
      const loop = loops ? loopOf(definition, id, index) : null;
      if (loop) out.push(t('node.ariaLoop', { loop: byId.get(loop)?.name ?? loop }));
      return out;
    };
    return {
      attrs,
      label(id) {
        const n = byId.get(id)!;
        const m = manifestOf(n.type);
        // Its name and type, where it is, its problems, its connection, its last run (EMB-27).
        const parts = [`${n.name ?? m?.label ?? n.id}, ${m ? t(`step.${m.type}`, null, m.label) : t('node.unknown', { type: n.type })}`, ...where(id)];
        const errors = errorsOf.get(id) ?? [];
        if (errors.length) parts.push(t.n('node.ariaIssues', errors.length, { first: errors[0].message }));
        const r = viewing ? undefined : record?.steps[id];
        const reauth = props.connections ? reauthOf(n, registry, conns) : null;
        if (reauth) parts.push(t('node.ariaReauth', { name: reauth }));
        if (r && r.status !== 'running') parts.push(t('node.ariaLast', { status: t(`st.${r.status}`, null, r.status) }));
        if (selection.includes(id)) parts.push(t('a11y.selected'));
        return parts.map((p) => p.trim().replace(/\.$/, '')).join('. ');
      },
    };
  }, [byId, issues, record, viewing, selection, manifestOf, t, attrs, definition, conns, connsSeen, props, registry]); // eslint-disable-line react-hooks/exhaustive-deps
  const cache = useRef(new WeakMap<object, Flow>()).current;
  const derived = useMemo(() => toNodes(definition, selection, editable, spoken, cache), [definition, selection, editable, spoken, cache]);
  // Positions while dragging, and React Flow's measurements, live here; the store gets positions when the drag ends.
  // A step that didn't change keeps what React Flow has for it. Worked out while rendering, so the canvas draws once per
  // change (G-19), and never copied into state there: React drops such an update when it skipped a measurement first.
  const [local, setNodes] = useState<CanvasNode[]>(derived);
  const latest = useRef(derived);
  latest.current = derived;
  const nodes = useMemo(() => keep(local, derived), [local, derived]);

  const edgeLabel = useCallback(
    (from: string, to: string, port: string) => {
      const name = (id: string) => byId.get(id)?.name ?? id;
      const fromNode = byId.get(from);
      const m = fromNode ? manifestOf(fromNode.type) : undefined;
      const portName = m && port !== 'out' ? t(`port.${m.type}.${port}`, null, t(`port.${port}`, null, portsOf(m, fromNode!.settings).find((p) => p.id === port)?.label ?? port)) : '';
      return portName ? t('a11y.edgePort', { from: name(from), to: name(to), port: portName }) : t('a11y.edge', { from: name(from), to: name(to) });
    },
    [byId, manifestOf, t]
  );

  const lastEdges = useRef<StepFlowEdge[]>([]);
  const edgeAttrs = useMemo(() => ({ 'aria-roledescription': t('a11y.connection') }), [t]);
  const edges: StepFlowEdge[] = useMemo(() => {
    const next = definition.edges.map((e) => {
      const port = portOf(e);
      const taken = !!record && record.steps[e.from]?.port === port && !!record.steps[e.to] && record.steps[e.to].status !== 'skipped';
      return kept(cache, e, {
        id: e.id,
        type: 'step',
        source: e.from,
        target: e.to,
        sourceHandle: port,
        selected: e.id === selectedEdge,
        ariaLabel: edgeLabel(e.from, e.to, port),
        domAttributes: edgeAttrs,
        data: { port, taken, dim: !!record && !taken },
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
      } as StepFlowEdge);
    });
    // Renaming a step changes no connection's label but its own: React Flow then has nothing to do.
    const prev = lastEdges.current;
    return (lastEdges.current = next.length === prev.length && next.every((e, i) => e === prev[i]) ? prev : next);
  }, [definition.edges, selectedEdge, record, edgeLabel, edgeAttrs, cache]);

  // Moves from the arrow keys, saved together once the keys stop, so a burst of nudges is one undo step (EMB-29).
  const nudged = useRef(new Map<string, { x: number; y: number }>());
  const nudgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragging = useRef(false);
  useEffect(() => () => void (nudgeTimer.current && clearTimeout(nudgeTimer.current)), []);

  /** Selection from React Flow (Enter or Space on a step or connection, or a click): into the store, as a click would. */
  const selectFrom = useCallback(
    (nodeIds: string[] | null, edgeId: string | null) => {
      const cur = store.getState();
      const ids = nodeIds ?? [];
      if (ids.join() === cur.selection.join() && edgeId === cur.selectedEdge) return;
      store.select(ids, ids.length ? null : edgeId);
      // Selecting redraws the step or connection; if focus fell to the page with it, put it back, so Delete still reaches it (EMB-29).
      const target = ids.length === 1 ? { kind: '.react-flow__node', id: ids[0] } : edgeId ? { kind: '.react-flow__edge', id: edgeId } : null;
      if (target) {
        const refocus = () => {
          const active = document.activeElement;
          if (active && active !== document.body) return;
          const el = [...(rootRef.current?.querySelectorAll<HTMLElement | SVGElement>(target.kind) ?? [])].find((e) => e.getAttribute('data-id') === target.id);
          el?.focus();
        };
        // Once after this frame, and again after React Flow has drawn the selection.
        requestAnimationFrame(refocus);
        setTimeout(refocus, 100);
      }
    },
    [store, rootRef]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<CanvasNode>[]) => {
      // Removal goes through the store; positions apply locally until saved.
      const moves = changes.filter((c) => c.type === 'position' || c.type === 'dimensions');
      if (moves.length) setNodes((ns) => applyNodeChanges(moves, keep(ns, latest.current)));
      const picks = changes.filter((c): c is Extract<NodeChange<CanvasNode>, { type: 'select' }> => c.type === 'select' && !isNote(c.id));
      if (picks.length) {
        const sel = new Set(store.getState().selection);
        for (const c of picks) c.selected ? sel.add(c.id) : sel.delete(c.id);
        selectFrom([...sel], null);
      }
      // A position change outside a drag is the arrow keys.
      if (dragging.current || !editable) return;
      for (const c of changes) if (c.type === 'position' && c.position && !c.dragging && !isNote(c.id)) nudged.current.set(c.id, c.position);
      if (!nudged.current.size) return;
      if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
      nudgeTimer.current = setTimeout(() => {
        const moved = [...nudged.current].map(([id, p]) => ({ id, x: p.x, y: p.y }));
        nudged.current.clear();
        actions.moveNodes(moved);
      }, 400);
    },
    [store, selectFrom, editable, actions]
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange<StepFlowEdge>[]) => {
      const pick = changes.find((c) => c.type === 'select' && c.selected);
      if (pick && pick.type === 'select') selectFrom(null, pick.id);
    },
    [selectFrom]
  );

  const onNodeDragStop = useCallback(
    (_e: unknown, _node: CanvasNode, dragged: CanvasNode[]) => {
      dragging.current = false;
      const steps = dragged.filter((n) => !isNote(n.id));
      if (steps.length) actions.moveNodes(steps.map((n) => ({ id: n.id, x: n.position.x, y: n.position.y })));
      for (const n of dragged.filter((x) => isNote(x.id))) actions.updateNote(n.id.slice(NOTE_PREFIX.length), { x: Math.round(n.position.x), y: Math.round(n.position.y) });
    },
    [actions]
  );

  const onConnect = useCallback((c: Connection) => void actions.connect(c.source, c.sourceHandle ?? 'out', c.target), [actions]);

  const onSelectionChange = useCallback(
    ({ nodes: ns, edges: es }: OnSelectionChangeParams) => {
      const ids = ns.map((n) => n.id).filter((id) => !isNote(id));
      const edge = es[0]?.id ?? null;
      const cur = store.getState();
      if (ids.join() === cur.selection.join() && edge === cur.selectedEdge) return;
      if (!ids.length && !edge && !cur.selection.length && !cur.selectedEdge) return;
      store.select(ids, ids.length ? null : edge);
    },
    [store]
  );

  // Moving without dragging (EMB-26): the click on the empty canvas after Move says where, before React Flow sees it.
  const rf = useReactFlow();
  const onPlace = (e: React.MouseEvent) => {
    const moving = ui.get().moving;
    if (!moving || !(e.target instanceof Element) || !e.target.classList.contains('react-flow__pane')) return;
    e.stopPropagation();
    const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    if (isNote(moving)) actions.updateNote(moving.slice(NOTE_PREFIX.length), { x: Math.round(p.x - 110), y: Math.round(p.y - 60) });
    else actions.moveNodes([{ id: moving, x: Math.round(p.x - NODE_W / 2), y: Math.round(p.y - NODE_H / 2) }]);
    ui.set({ moving: null });
  };

  const onDragOver = (e: DragEvent) => {
    if (readOnly || !e.dataTransfer.types.includes(STEP_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const onDrop = (e: DragEvent) => {
    const type = e.dataTransfer.getData(STEP_MIME);
    if (!type || readOnly || !flow.current) return;
    e.preventDefault();
    const at = flow.current.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    actions.addStep(type, { at });
  };

  // React Flow's own descriptions and announcements, in the editor's language and saying what the keys really do.
  const ariaLabels = useMemo(
    () => ({
      'node.a11yDescription.default': t('a11y.stepKeys'),
      'node.a11yDescription.keyboardDisabled': t('a11y.stepKeys'),
      'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }: { direction: string; x: number; y: number }) => t('a11y.moved', { direction: t(`a11y.dir.${direction}`, null, direction), x: Math.round(x), y: Math.round(y) }),
      'edge.a11yDescription.default': t('a11y.connectionKeys'),
      'minimap.ariaLabel': t('aria.minimap'),
      'handle.ariaLabel': t('a11y.handle'),
    }),
    [t]
  );

  const onMove = useCallback((_e: unknown, vp: Viewport) => ui.set({ zoom: vp.zoom }), [ui]);
  const nodeColor = useCallback((n: CanvasNode) => (n.type === 'note' ? 'var(--kwwb-note, #f5d76e)' : colorOf(manifestOf((n.data as { node: { type: string } }).node.type))), [manifestOf]);
  const pan = props.wheel === 'pan';

  return (
    // Focusable, so a click on the empty canvas, or deleting the focused step, leaves focus with the editor's keys.
    <div className={`kwwb-canvas${running ? ' is-running' : ''}`} tabIndex={-1} onDragOver={onDragOver} onDrop={onDrop} onClickCapture={onPlace}>
      <ReactFlow<CanvasNode, StepFlowEdge>
        // The drawing keeps its geometry in every language; its controls and the text in its steps mirror (EMB-24).
        dir="ltr"
        attributionPosition={dir === 'rtl' ? 'bottom-left' : 'bottom-right'}
        nodes={nodes}
        edges={edges}
        onlyRenderVisibleElements={definition.nodes.length > VISIBLE_ONLY}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={(inst) => {
          flow.current = inst as never;
          requestAnimationFrame(() => inst.fitView({ padding: 0.2, maxZoom: 1 }));
        }}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStart={() => void (dragging.current = true)}
        onNodeDragStop={onNodeDragStop}
        onConnect={onConnect}
        onSelectionChange={onSelectionChange}
        onMove={onMove}
        onNodeClick={(e, n) => !isNote(n.id) && actions.select(n.id, { additive: e.shiftKey || e.metaKey || e.ctrlKey })}
        onPaneClick={() => {
          rootRef.current?.querySelector<HTMLElement>('.kwwb-canvas')?.focus({ preventScroll: true });
          if (ui.get().overlay) ui.set({ overlay: null });
          if (store.getState().selection.length || store.getState().selectedEdge) store.select([]);
        }}
        onEdgeClick={(_e, edge) => store.select([], edge.id)}
        nodesDraggable={editable}
        nodesConnectable={editable}
        elementsSelectable
        deleteKeyCode={null}
        selectionKeyCode="Shift"
        multiSelectionKeyCode={['Meta', 'Control', 'Shift']}
        snapToGrid
        snapGrid={[10, 10]}
        minZoom={0.25}
        maxZoom={2}
        zoomOnScroll={pan}
        panOnScroll={pan}
        preventScrolling={pan}
        zoomActivationKeyCode={['Meta', 'Control']}
        zoomOnDoubleClick={false}
        connectionRadius={28}
        isValidConnection={(c) => c.source !== c.target}
        aria-label={t('aria.canvas', { mod: mac ? 'Command' : 'Control' })}
        defaultEdgeOptions={{ type: 'step' }}
        ariaLabelConfig={ariaLabels}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} className="kwwb-grid" />
        <Frames definition={definition} />
        <Groups definition={definition} editable={editable} />
        {size === 'xl' || size === 'lg' ? (
          // Hidden from assistive technology (CNV-04): the outline (CNV-11) is the list to navigate by. The wrapper isn't positioned, so the minimap still sits in its corner.
          <div aria-hidden="true" className="kwwb-minimap-box">
            <MiniMap className="kwwb-minimap" position={dir === 'rtl' ? 'bottom-left' : 'bottom-right'} pannable zoomable nodeColor={nodeColor} nodeBorderRadius={8} />
          </div>
        ) : null}
      </ReactFlow>
      {!definition.nodes.length ? <EmptyState /> : null}
      <Moving />
      <Comparing />
    </div>
  );
}
