/**
 * The editor's state: the definition being edited, its history, the
 * selection, and what the checks found. Plain TypeScript with a subscribe
 * function, read in React through `useEditor` (useSyncExternalStore), so the
 * graph edits can be tested without rendering anything.
 */
import {
  canonicalJson,
  featuresUsed,
  isFeature,
  migrate,
  validate,
  type StepRegistry,
  type ValidationIssue,
  type WorkflowDefinition,
} from '@kraftwizard/workflow-core';
import { placeMissing } from './operations';

/** A problem the host's own `validate` rule found, shown with the builder's issues. */
export interface HostIssue {
  nodeId?: string;
  field?: string;
  message: string;
  level?: 'error' | 'warning';
}

/** An issue the editor shows: from {@link validate} in workflow-core, or from the host's own rules. */
export interface EditorIssue {
  code: string;
  level: 'error' | 'warning';
  message: string;
  nodeId?: string;
  edgeId?: string;
  field?: string;
  /** Raised by the host's `validate`, not the builder. */
  host?: boolean;
}

/**
 * The editor's state: the definition, the selection, the issues, undo and
 * redo, and whether there are unsaved changes.
 */
export interface EditorState {
  definition: WorkflowDefinition;
  /** Selected step IDs; the first is the one the inspector shows. */
  selection: string[];
  selectedEdge: string | null;
  issues: EditorIssue[];
  canUndo: boolean;
  canRedo: boolean;
  dirty: boolean;
  /** The revision the definition was loaded or last saved at (save conflicts). */
  revision: string | number | null;
  /** Changes made by migrating the definition on load, to tell the person. */
  migrated: string[];
}

/**
 * Options for {@link EditorStore}: the step manifests, the steps this account
 * may use, and the host's own rules.
 */
export interface EditorOptions {
  registry: StepRegistry;
  allowedSteps?: readonly string[] | null;
  validate?: (definition: WorkflowDefinition) => HostIssue[];
  /** The editor's own checks beyond workflow-core's, such as references against output schemas. */
  checks?: (definition: WorkflowDefinition) => EditorIssue[];
  onHostError?: (area: string, error: unknown) => void;
  /** Most steps kept for undo. */
  historyLimit?: number;
  /**
   * Milliseconds a typing edit (one with `coalesce`) waits, after the last
   * keystroke, before the checks and the unsaved test run again.
   * Until then `dirty` is true and `issues` are the last ones found;
   * {@link EditorStore.flush} runs them at once. 0, the default, checks every edit.
   */
  checkDelay?: number;
}

type Listener = () => void;

/**
 * The definition with `requires` listing exactly the post-v1 features it
 * uses, plus any declared feature this version doesn't know (it came from a
 * newer editor), so a runtime without them refuses it (format.md).
 */
function withRequires(def: WorkflowDefinition): WorkflowDefinition {
  const unknown = (def.requires ?? []).filter((f) => !isFeature(f));
  const requires = [...new Set([...featuresUsed(def), ...unknown])].sort();
  const same = requires.length === (def.requires?.length ?? 0) && requires.every((f, i) => def.requires![i] === f);
  if (same) return def;
  const { requires: _old, ...rest } = def;
  void _old;
  return requires.length ? { ...rest, requires } : (rest as WorkflowDefinition);
}
const HISTORY = 100;
/** Edits of the same kind within this window undo together, e.g. typing into a setting. */
const COALESCE_MS = 800;

/**
 * The editor's state as a plain store with `getState` and `subscribe`, so
 * graph edits, undo and checks can be tested without React. Migrates the
 * definition on load.
 */
export class EditorStore {
  private state: EditorState;
  private past: WorkflowDefinition[] = [];
  private future: WorkflowDefinition[] = [];
  private savedJson: string;
  private lastEdit: { key: string; at: number } | null = null;
  private loaded = 0;
  private pending: ReturnType<typeof setTimeout> | null = null;
  private source: 'user' | 'load' | 'remote' = 'load';
  private listeners = new Set<Listener>();

  constructor(
    definition: unknown,
    private options: EditorOptions
  ) {
    const { definition: def, changes } = this.prepare(definition);
    this.savedJson = canonicalJson(def);
    this.state = {
      definition: def,
      selection: [],
      selectedEdge: null,
      issues: [],
      canUndo: false,
      canRedo: false,
      dirty: false,
      revision: null,
      migrated: changes,
    };
    this.state.issues = this.check(def);
  }

  getState = (): EditorState => this.state;

  /** Migrates a definition from outside, and lays out the steps that have no position, which isn't an edit to save. */
  private prepare(definition: unknown): { definition: WorkflowDefinition; changes: string[] } {
    const { definition: def, changes } = migrate(definition, this.options.registry);
    return { definition: placeMissing(def, this.options.registry), changes };
  }

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private emit(patch: Partial<EditorState>): void {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  setOptions(patch: Partial<EditorOptions>): void {
    this.options = { ...this.options, ...patch };
    this.flush();
    this.emit({ issues: this.check(this.state.definition) });
  }

  /** Builder checks plus the host's own rules. A host rule that throws is reported, never fatal. */
  check(def: WorkflowDefinition): EditorIssue[] {
    const core: EditorIssue[] = validate(def, { registry: this.options.registry, allowedSteps: this.options.allowedSteps ?? null }).issues.map(
      (i: ValidationIssue) => ({ code: i.code, level: i.level, message: i.message, nodeId: i.nodeId, edgeId: i.edgeId, field: i.field })
    );
    try {
      if (this.options.checks) core.push(...this.options.checks(def));
    } catch (e) {
      this.options.onHostError?.('checks', e);
    }
    if (!this.options.validate) return core;
    try {
      const host = this.options.validate(def) ?? [];
      return [...core, ...host.map((h) => ({ code: 'host', level: h.level ?? 'error', message: h.message, nodeId: h.nodeId, field: h.field, host: true }) as EditorIssue)];
    } catch (e) {
      this.options.onHostError?.('validate', e);
      return core;
    }
  }

  /**
   * Replaces the definition as one undoable edit. Pass `coalesce` to merge
   * with the previous edit of the same key, so typing a name is one undo.
   */
  apply(next: WorkflowDefinition, options: { coalesce?: string; select?: string[] } = {}): void {
    const now = Date.now();
    const merge = options.coalesce && this.lastEdit?.key === options.coalesce && now - this.lastEdit.at < COALESCE_MS;
    if (!merge) {
      this.past.push(this.state.definition);
      if (this.past.length > (this.options.historyLimit ?? HISTORY)) this.past.shift();
    }
    this.lastEdit = options.coalesce ? { key: options.coalesce, at: now } : null;
    this.future = [];
    this.source = 'user';
    this.commit(next, options.select, !!options.coalesce && !!this.options.checkDelay);
  }

  private commit(input: WorkflowDefinition, select?: string[], later = false): void {
    const def = withRequires(input);
    const ids = new Set(def.nodes.map((n) => n.id));
    const selection = (select ?? this.state.selection).filter((id) => ids.has(id));
    const selectedEdge = this.state.selectedEdge && def.edges.some((e) => e.id === this.state.selectedEdge) ? this.state.selectedEdge : null;
    if (this.pending) clearTimeout(this.pending);
    this.pending = later ? setTimeout(() => this.flush(), this.options.checkDelay) : null;
    this.emit({
      definition: def,
      selection,
      selectedEdge,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      // While typing, the checks wait for a pause (G-19).
      ...(later ? { dirty: true } : this.checked(def)),
    });
  }

  private checked(def: WorkflowDefinition): Pick<EditorState, 'issues' | 'dirty'> {
    return { issues: this.check(def), dirty: canonicalJson(def) !== this.savedJson };
  }

  /** Runs the checks and the unsaved test that a typing edit put off (`checkDelay`), now. */
  flush(): void {
    if (!this.pending) return;
    clearTimeout(this.pending);
    this.pending = null;
    this.emit(this.checked(this.state.definition));
  }

  /**
   * Applies someone else's edit: to the definition and to every undo
   * and redo step, so undoing your own edit never reverts theirs. Not an undo
   * step itself.
   */
  applyRemote(change: (def: WorkflowDefinition) => WorkflowDefinition): void {
    this.source = 'remote';
    this.past = this.past.map(change);
    this.future = this.future.map(change);
    this.commit(change(this.state.definition));
  }

  undo(): boolean {
    const prev = this.past.pop();
    if (!prev) return false;
    this.future.push(this.state.definition);
    this.lastEdit = null;
    this.source = 'user';
    this.commit(prev);
    return true;
  }

  redo(): boolean {
    const next = this.future.pop();
    if (!next) return false;
    this.past.push(this.state.definition);
    this.lastEdit = null;
    this.source = 'user';
    this.commit(next);
    return true;
  }

  /** Loads a definition from outside: no undo step, and it counts as saved unless `dirty`. */
  load(definition: unknown, options: { revision?: string | number | null; dirty?: boolean; keepHistory?: boolean } = {}): void {
    const { definition: def, changes } = this.prepare(definition);
    this.loaded++;
    if (!options.keepHistory) {
      this.past = [];
      this.future = [];
    }
    if (!options.dirty) this.savedJson = canonicalJson(def);
    this.lastEdit = null;
    this.source = 'load';
    this.emit({ migrated: changes, ...(options.revision !== undefined ? { revision: options.revision } : {}) });
    this.commit(def, []);
  }

  /** Where the definition's last change came from: an edit, undo or redo, a load, or a co-editor. */
  get changeSource(): 'user' | 'load' | 'remote' {
    return this.source;
  }

  /**
   * How many definitions have loaded, so a save that comes back after
   * another one loaded can tell.
   */
  get loads(): number {
    return this.loaded;
  }

  /**
   * Marks `definition` — the one sent to the host, by default the current
   * one — as saved. Edits made since stay unsaved.
   */
  markSaved(revision?: string | number | null, definition: WorkflowDefinition = this.state.definition): void {
    this.savedJson = canonicalJson(definition);
    this.emit({ dirty: canonicalJson(this.state.definition) !== this.savedJson, ...(revision !== undefined ? { revision } : {}) });
  }

  setRevision(revision: string | number | null): void {
    this.emit({ revision });
  }

  select(ids: string[], edge: string | null = null): void {
    this.emit({ selection: ids, selectedEdge: edge });
  }

  dismissMigrated(): void {
    this.emit({ migrated: [] });
  }

  get errors(): EditorIssue[] {
    return this.state.issues.filter((i) => i.level === 'error');
  }
}
