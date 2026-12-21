import { createContext, useContext } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { useStoreWithEqualityFn } from 'zustand/traditional';
import { shallow } from 'zustand/shallow';
import type { FormSchema, FieldDefinition, ConditionalRule, ValidationRule } from '@kraftwizard/forms-core';
import { componentRegistry, migrateSchema, validateSchema } from '@kraftwizard/forms-core';
import {
  findPath,
  getAtPath,
  updateAtPath,
  removeAtPath,
  insertAtPath,
  flattenFields,
  cloneFieldTree,
  migrateLegacyActions,
  nameProblem,
} from './paths';
import { migrateDefaultValues } from '../utils/defaultValues';
import { migrateLegacyProps } from '../utils/migrateProps';
import { schemaFromPastedText } from '../utils/codegen';
import { clickInsertTarget, createField, insertWithRules, nameSubtree, resolveTarget, type InsertTarget } from './structure';
import { pointCopyAtItself, renameReferences } from './references';

export type { InsertTarget } from './structure';

/**
 * Bring a stored or pasted field tree up to the current schema contract.
 * Runs on every path a schema enters by, so old drafts heal on load.
 */
const migrateFields = (fields: FieldDefinition[]): FieldDefinition[] =>
  migrateDefaultValues(migrateLegacyProps(migrateLegacyActions(fields)));

export type { FieldPath } from './paths';
export {
  findPath,
  getAtPath,
  flattenFields,
  nameProblem,
  slugifyName,
  uniqueName,
} from './paths';

/**
 * Device view type for responsive preview
 */
export type DeviceView = 'desktop' | 'tablet' | 'mobile';

/**
 * Device dimensions for preview
 */
export const deviceDimensions: Record<DeviceView, { width: number; height: number; label: string }> = {
  desktop: { width: 1200, height: 800, label: 'Desktop' },
  tablet: { width: 768, height: 1024, label: 'Tablet' },
  mobile: { width: 375, height: 667, label: 'Mobile' },
};

/** Cap on undo history. Unbounded history grew a full schema copy per keystroke. */
const MAX_HISTORY = 50;

/** Window within which same-target edits merge into one undo step. */
const COALESCE_MS = 500;

/** localStorage key for the autosaved draft, unless a designer is given another. */
export const DEFAULT_STORAGE_KEY = 'kraftwizard.forms.builder.draft';

export interface FieldLayout {
  /** @deprecated Never rendered. Width is `columnSpan` on the 12-column grid. */
  width?: number;
  /** @deprecated Never rendered. Width is `columnSpan` on the 12-column grid. */
  widthUnit?: '%' | 'px' | 'rem';
  columnSpan?: number;
  rowStart?: number;
  row?: number;
  marginTop?: string;
  marginBottom?: string;
  marginLeft?: string;
  marginRight?: string;
}

/**
 * Builder state interface
 */
export interface BuilderState {
  schema: FormSchema;
  selectedFieldId: string | null;
  /**
   * How the current selection came about. Clicking a palette item while a
   * container is selected adds into it — but only when the *user* selected
   * that container. A container that merely became selected because it was
   * just inserted would otherwise swallow the next click too, so clicking
   * seven containers in a row nested them seven deep.
   */
  selectionSource: 'user' | 'insert' | null;
  isPreviewMode: boolean;
  showPreviewPanel: boolean;
  deviceView: DeviceView;

  canUndo: boolean;
  canRedo: boolean;

  /**
   * Counts the designer's own changes to the schema — edits, undo, redo,
   * imports, templates — and not loads. `FormBuilder` calls `onChange` when
   * it moves, so a host hears about what the user did and never about the
   * form it handed in itself.
   */
  revision: number;
  /**
   * The `revision` last saved through the host's `onSave`, or the one the
   * form was opened at.
   */
  savedRevision: number;
  /** The user has changed the form since it was opened or last saved. */
  isDirty: boolean;
  /**
   * Mark `revision` as saved: the one handed to `onSave`, not the current
   * one, so an edit made while the save ran stays unsaved. `schema` is the
   * form as it was saved, which the autosaved draft is then measured
   * against; without it, the current form when `revision` is current.
   */
  markSaved: (revision: number, schema?: FormSchema) => void;
  /**
   * What the user last did to the form's fields — added, deleted, pasted or
   * duplicated one (named by its label), or undid or redid a change — for
   * the designer to tell a screen reader. `n` counts changes, so the same
   * change twice is two. `null` until there is one.
   */
  lastChange: { kind: 'add' | 'delete' | 'paste' | 'duplicate' | 'undo' | 'redo'; name: string; n: number } | null;
  /** Asks the toolbar to save, as its Save button does (Cmd/Ctrl+S). Counts requests. */
  saveRequests: number;
  requestSave: () => void;

  // Schema
  /**
   * Open a form: replace the schema outright (never merged with the one
   * before), bring it up to the current contract, and start a fresh undo
   * history and selection. Not an edit, so it does not move `revision`.
   *
   * `updateSchema` merged the host's form into whatever the store held, so a
   * form opened after another inherited its description and theme, and one
   * undo brought the other form back.
   */
  loadSchema: (schema: FormSchema) => void;
  /**
   * Replace the whole schema as one undoable edit — a template, say.
   * Nothing of the previous form is kept.
   */
  replaceSchema: (schema: FormSchema) => void;
  /**
   * Take a change the host made to the form (a controlled `value`): one
   * entry in the undo history, kept selection where the field is still
   * there, and no new `revision`, as it is not the user's edit, so
   * `onChange` does not report it back. A schema equal to the current one
   * changes nothing.
   */
  applyExternal: (schema: FormSchema) => void;
  /**
   * Change form-level settings. Consecutive edits to the same part of the
   * form within half a second are one undo step: `coalesceKey` names that
   * part (a theme token, say), and by default it is the top-level keys the
   * update changes. Each keystroke and colour-picker tick used to be its own
   * step, so dragging a colour for two seconds pushed every structural edit
   * out of the 50-step history.
   */
  updateSchema: (updates: Partial<FormSchema>, coalesceKey?: string) => void;

  // Fields — all of these work at any depth
  /** A new field of `type` from its descriptor, with its starter children. */
  createField: (type: string, props?: Record<string, unknown>) => FieldDefinition;
  /**
   * Insert a field anywhere, applying the structural rules its descriptors
   * declare (a Tab goes in Tabs; a field dropped on Tabs goes in a Tab).
   */
  insertField: (field: FieldDefinition, target: InsertTarget) => void;
  /** Move an existing field anywhere, under the same rules as `insertField`. */
  placeField: (fieldId: string, target: InsertTarget) => void;
  addField: (field: FieldDefinition, index?: number) => void;
  addFieldToContainer: (containerId: string, field: FieldDefinition, position?: number) => void;
  removeField: (fieldId: string) => void;
  /** Change a field; a key given as `undefined` is removed. */
  updateField: (fieldId: string, updates: Partial<FieldDefinition>) => void;
  updateFieldProps: (fieldId: string, props: Record<string, unknown>) => void;
  /**
   * Set a field's data key, exactly as written. Returns why it was refused —
   * empty, a character a key cannot hold, reserved, or another field's — or
   * `null` once it is set.
   */
  renameField: (fieldId: string, name: string) => string | null;
  /**
   * Move a field anywhere, including into or out of a container.
   *
   * The destination is a parent plus an index rather than a raw path: a path
   * is ambiguous here, because it would have to be read against the tree
   * *after* the source is removed, and indices shift.
   */
  moveFieldTo: (fieldId: string, target: { parentId: string | null; index: number }) => void;
  /**
   * Move a field one place up or down among its siblings — the keyboard and
   * single-pointer alternative to dragging. Does nothing at either end.
   */
  nudgeField: (fieldId: string, direction: 'up' | 'down') => void;
  duplicateField: (fieldId: string) => void;

  // Clipboard
  copyField: (fieldId: string) => void;
  /**
   * Paste the copied field — or `field`, one copied elsewhere — into a
   * container given by id, at a target, or, with neither, where clicking a
   * palette item would put it.
   */
  pasteField: (target?: string | InsertTarget, field?: FieldDefinition) => void;

  setFieldLayout: (fieldId: string, layout: FieldLayout) => void;
  selectField: (fieldId: string | null) => void;

  togglePreviewMode: () => void;
  openPreviewPanel: () => void;
  closePreviewPanel: () => void;
  setDeviceView: (view: DeviceView) => void;

  undo: () => void;
  redo: () => void;

  addValidationRule: (fieldId: string, rule: ValidationRule) => void;
  removeValidationRule: (fieldId: string, ruleIndex: number) => void;
  updateValidationRule: (
    fieldId: string,
    ruleIndex: number,
    updates: Partial<ValidationRule>
  ) => void;

  addConditionalRule: (fieldId: string, rule: ConditionalRule) => void;
  removeConditionalRule: (fieldId: string, ruleIndex: number) => void;
  updateConditionalRule: (
    fieldId: string,
    ruleIndex: number,
    updates: Partial<ConditionalRule>
  ) => void;

  importSchema: (json: string) => void;
  exportSchema: () => string;
  clearCanvas: () => void;

  /** Discard the autosaved draft and reset. */
  resetDraft: () => void;

  /**
   * Open the autosaved draft, if autosave is on and there is a sound one;
   * `false` when there is none. The designer calls it once mounted, when
   * the host opened no form. A change the host hears of through `onChange`:
   * it was never told of the draft's edits.
   */
  restoreDraft: () => boolean;

  /**
   * The autosaved draft on offer over the form the host opened, and when
   * it was written (ms since the epoch); `null` when there is none. Set by
   * `offerDraft`; the designer shows it as a prompt to restore or discard.
   */
  draftOffer: { savedAt: number } | null;
  /**
   * Offer the autosaved draft when it is newer than the form now open: its
   * edits were made to this very version of the form, which therefore does
   * not have them. A draft of another form, or of an older version of this
   * one, is not offered. The designer calls it after opening `initialSchema`.
   */
  offerDraft: () => boolean;
  /** Open the offered draft, as one undoable change reported to `onChange`. */
  acceptDraft: () => void;
  /** Turn the offered draft down, and remove it from storage. */
  declineDraft: () => void;

  /**
   * Write the autosave now instead of after its debounce. False when the
   * draft could not be stored (autosave off, storage blocked or full).
   */
  flushDraft: () => boolean;
  /** Write an autosave that is still waiting, if there is one. */
  flushPendingDraft: () => void;
}

/**
 * What the store keeps for itself, out of the public `BuilderState`: the
 * undo history, the clipboard, and the designer's own hook into autosave.
 * They were published with the rest, so each was an API to keep.
 */
export interface BuilderInternals {
  history: FormSchema[];
  historyIndex: number;
  /** Field subtree held for paste. */
  clipboard: FieldDefinition | null;
  /**
   * Drop an autosave still waiting to be written. The designer calls it when
   * a change takes it down, so the change that did it is not saved for every
   * reload to load again.
   */
  cancelDraftSave: () => void;
}

/** A store's whole state, as the designer itself sees it. */
export type InternalState = BuilderState & BuilderInternals;

/** The designer's view of a store: its internals too. */
export const internals = (store: BuilderStore) => store as StoreApi<InternalState>;

const defaultSchema: FormSchema = {
  id: 'form-1',
  version: '1.0.0',
  title: 'New Form',
  fields: [],
  settings: {},
};

/**
 * A short fingerprint of a schema, to tell one version of a form from
 * another without keeping a copy of it.
 */
function fingerprint(schema: FormSchema): string {
  const text = JSON.stringify(schema);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36) + text.length.toString(36);
}

/** What is kept beside a draft: when it was written, and the form it was edited from. */
interface DraftMeta {
  savedAt: number;
  /** The fingerprint of the form last opened or saved when the draft was written. */
  base?: string;
}

const metaKey = (storageKey: string) => `${storageKey}.meta`;

function readMeta(storageKey: string): DraftMeta | null {
  try {
    const meta = JSON.parse(window.localStorage.getItem(metaKey(storageKey)) ?? 'null') as DraftMeta | null;
    return meta && typeof meta.savedAt === 'number' ? meta : null;
  } catch {
    return null;
  }
}

/** Remove a draft and what is kept beside it. */
function removeDraft(storageKey: string): void {
  try {
    window.localStorage.removeItem(storageKey);
    window.localStorage.removeItem(metaKey(storageKey));
  } catch {
    // Storage disabled; nothing to clear.
  }
}

/** What a screen reader calls a field: its label, else its key, else its type. */
const spoken = (field?: FieldDefinition | null): string =>
  !field ? '' : typeof field.props?.label === 'string' && field.props.label ? field.props.label : (field.name ?? field.type);

function generateId(): string {
  return `field-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * An error the designer can say in its own language: `code` names it,
 * `detail` is what it quotes (core's list of a schema's problems).
 */
function coded(message: string, code: string, detail?: string): Error {
  return Object.assign(new Error(message), { code, detail });
}

/** Larger than any real form, by a long way. */
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** The first few structural errors in a schema, as one message, or `null`. */
function schemaErrors(schema: unknown): string | null {
  const errors = validateSchema(schema).issues.filter((issue) => issue.severity === 'error');
  if (!errors.length) return null;
  const listed = errors.slice(0, 3).map((issue) => `${issue.path || 'schema'}: ${issue.message}`);
  if (errors.length > 3) listed.push(`and ${errors.length - 3} more`);
  return listed.join('; ');
}

/**
 * Restore the autosaved draft, if there is a sound one.
 *
 * A draft with structural errors is set aside under another key rather than
 * loaded — it used to be loaded, crash the designer, and crash it again on
 * every reload until storage was cleared by hand — or destroyed.
 */
function loadDraft(storageKey: string): FormSchema | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FormSchema;
    const problem =
      !parsed || typeof parsed !== 'object' || !Array.isArray(parsed.fields) ? 'no `fields` array' : schemaErrors(parsed);
    if (problem) {
      window.localStorage.setItem(`${storageKey}.rejected`, raw);
      window.localStorage.removeItem(storageKey);
      console.warn(`[KraftWizard] The saved draft was set aside (${storageKey}.rejected): ${problem}`);
      return null;
    }
    return { ...parsed, fields: migrateFields(parsed.fields) };
  } catch {
    return null;
  }
}

export interface BuilderStoreOptions {
  /**
   * localStorage key of the autosaved draft. Give each user and form its own
   * — on a shared machine, one key meant the next user opened the last one's
   * unsaved form. Defaults to {@link DEFAULT_STORAGE_KEY}.
   */
  storageKey?: string;
  /** Autosave a draft and restore it on the next visit. Defaults to true. */
  autosave?: boolean;
}

/** A designer's state. Each `<FormBuilder>` has its own. */
export type BuilderStore = StoreApi<BuilderState>;

/**
 * A designer store. `<FormBuilder>` makes its own; create one to drive a
 * designer from outside (pass it as `store`) or to give your own layout of
 * designer panels one (`<BuilderStoreProvider value={store}>`).
 *
 * There used to be a single store, made at import: every designer on a page
 * shared one form and one undo history, and its draft was read before any
 * page code ran — under one key for every form, tenant and user.
 */
export function createBuilderStore(options: BuilderStoreOptions = {}): BuilderStore {
  const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const autosave = options.autosave !== false;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  /** The schema an autosave is waiting to write, if one is. */
  let pending: FormSchema | undefined;
  /**
   * The fingerprint of the form last opened or saved: a draft written while
   * it is open holds edits to that version of the form, and is newer than it.
   */
  let savedBase: string | undefined;
  /** The draft `offerDraft` found, until it is taken or turned down. */
  let offered: FormSchema | undefined;

  /** Write the note beside the draft: when, and edited from which form. */
  const writeMeta = () => {
    const meta: DraftMeta = { savedAt: Date.now(), base: savedBase };
    window.localStorage.setItem(metaKey(storageKey), JSON.stringify(meta));
  };

  /** Write `schema` as the draft now; false when storage refuses it. */
  const writeDraft = (schema: FormSchema): boolean => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(schema));
      writeMeta();
      return true;
    } catch {
      // Quota exceeded or storage disabled — autosave is best-effort.
      return false;
    }
  };

  /** Debounced autosave. A refresh used to lose the whole form. */
  const saveDraft = (schema: FormSchema) => {
    if (!autosave || typeof window === 'undefined') return;
    clearTimeout(saveTimer);
    pending = schema;
    saveTimer = setTimeout(() => {
      pending = undefined;
      writeDraft(schema);
    }, 400);
  };

  const cancelSave = () => {
    clearTimeout(saveTimer);
    pending = undefined;
  };

  const store = createStore<InternalState>()((set, get) => {
    /**
     * What the last history entry was, for coalescing.
     *
     * Scoped to the store instance rather than the module: module-level mutable
     * state leaks between store instances and, in tests, between cases.
     */
    let lastCommit: { key: string | null; at: number; index: number } = {
      key: null,
      at: 0,
      index: -1,
    };
    /**
     * Push a schema onto the history stack.
     *
     * `coalesceKey` merges consecutive edits to the same target within
     * {@link COALESCE_MS} into one undo step — otherwise every keystroke in a
     * property field was its own entry, each holding a full schema copy.
     */
    const commit = (schema: FormSchema, coalesceKey?: string) => {
      const state = get();
      const now = Date.now();

      const shouldCoalesce =
        coalesceKey !== undefined &&
        lastCommit.key === coalesceKey &&
        now - lastCommit.at < COALESCE_MS &&
        // Only merge into the entry we ourselves last wrote. Without this, an
        // undo, a redo, or a host replacing the state could let an edit merge
        // into an entry from a different point in the timeline.
        lastCommit.index === state.historyIndex &&
        state.history.length > 0;

      let history: FormSchema[];
      if (shouldCoalesce) {
        history = state.history.slice(0, state.historyIndex + 1);
        history[history.length - 1] = schema;
      } else {
        history = [...state.history.slice(0, state.historyIndex + 1), schema];
        if (history.length > MAX_HISTORY) history = history.slice(history.length - MAX_HISTORY);
      }

      lastCommit = { key: coalesceKey ?? null, at: now, index: history.length - 1 };

      set({
        schema,
        history,
        historyIndex: history.length - 1,
        canUndo: history.length > 1,
        canRedo: false,
        revision: state.revision + 1,
          isDirty: true,
      });

      saveDraft(schema);
    };

    /** A whole schema from outside, checked and brought up to date. */
    const prepare = (schema: FormSchema): FormSchema => {
      if (!schema || typeof schema !== 'object' || !Array.isArray(schema.fields)) {
        throw coded('Not a KraftWizard schema: expected an object with a `fields` array', 'not-schema');
      }
      // The library's own contract first, then the designer's legacy props.
      const current = migrateSchema(schema);
      return { ...defaultSchema, ...current, fields: migrateFields(current.fields) };
    };

    /**
     * The selection to keep once `schema` is showing: none when the selected
     * field is not in it. Undoing an insert left the inspector on a field
     * that no longer existed.
     */
    const selectionIn = (schema: FormSchema, state: BuilderState) =>
      state.selectedFieldId && !findPath(schema.fields, state.selectedFieldId)
        ? { selectedFieldId: null, selectionSource: null }
        : {};

    /** Apply an update to a field found anywhere in the tree. */
    /** Note what the user just did, for the designer's announcements. */
    const noteChange = (kind: NonNullable<BuilderState['lastChange']>['kind'], field?: FieldDefinition | null) =>
      set((state) => ({ lastChange: { kind, name: spoken(field), n: (state.lastChange?.n ?? 0) + 1 } }));

    const withField = (
      fieldId: string,
      update: (field: FieldDefinition) => FieldDefinition,
      coalesceKey?: string
    ) => {
      const state = get();
      const path = findPath(state.schema.fields, fieldId);
      if (!path) return;

      const fields = updateAtPath(state.schema.fields, path, update);
      commit({ ...state.schema, fields }, coalesceKey);
    };

    return {
      schema: defaultSchema,
      selectedFieldId: null,
      selectionSource: null,
      isPreviewMode: false,
      showPreviewPanel: false,
      deviceView: 'desktop',
      history: [defaultSchema],
      historyIndex: 0,
      canUndo: false,
      canRedo: false,
      clipboard: null,
      revision: 0,
      savedRevision: 0,
      isDirty: false,
      saveRequests: 0,
      draftOffer: null,
      lastChange: null,
      markSaved: (revision, schema) => {
        const state = get();
        const saved = schema ?? (state.revision === revision ? state.schema : undefined);
        if (saved) {
          savedBase = fingerprint(saved);
          // The draft is now measured against the form as saved: a later
          // visit offers it only if it holds edits the save did not.
          if (autosave && !pending && typeof window !== 'undefined') {
            try {
              if (window.localStorage.getItem(storageKey) !== null) writeMeta();
            } catch {
              // Storage disabled; autosave is best-effort.
            }
          }
        }
        set({ savedRevision: revision, isDirty: state.revision !== revision });
      },
      requestSave: () => set((state) => ({ saveRequests: state.saveRequests + 1 })),

      loadSchema: (schema) => {
        const loaded = prepare(schema);
        lastCommit = { key: null, at: 0, index: -1 };
        savedBase = fingerprint(loaded);
        offered = undefined;
        set((state) => ({
          draftOffer: null,
          schema: loaded,
          history: [loaded],
          historyIndex: 0,
          canUndo: false,
          canRedo: false,
          // A form just opened has nothing unsaved.
          savedRevision: state.revision,
          isDirty: false,
          selectedFieldId: null,
          selectionSource: null,
        }));
      },

      applyExternal: (schema) => {
        const next = prepare(schema);
        const state = get();
        if (JSON.stringify(next) === JSON.stringify(state.schema)) return;
        let history = [...state.history.slice(0, state.historyIndex + 1), next];
        if (history.length > MAX_HISTORY) history = history.slice(history.length - MAX_HISTORY);
        // The user's next edit starts an undo step of its own.
        lastCommit = { key: null, at: 0, index: -1 };
        set({
          schema: next,
          history,
          historyIndex: history.length - 1,
          canUndo: history.length > 1,
          canRedo: false,
          ...selectionIn(next, state),
        });
        saveDraft(next);
      },

      replaceSchema: (schema) => {
        commit(prepare(schema));
        set({ selectedFieldId: null, selectionSource: null });
      },

      updateSchema: (updates, coalesceKey) => {
        const current = get().schema as unknown as Record<string, unknown>;
        const changed = Object.keys(updates)
          .filter((key) => (updates as Record<string, unknown>)[key] !== current[key])
          .sort();
        const next: Record<string, unknown> = { ...get().schema, ...updates };
        // A key set to `undefined` is unset, not kept with no value.
        for (const [key, value] of Object.entries(updates)) if (value === undefined) delete next[key];
        commit(next as unknown as FormSchema, coalesceKey ?? `schema:${changed.join(',')}`);
      },

      createField: (type, props) => createField(type, props, generateId),

      insertField: (field, target) => {
        const state = get();
        // Every field in the subtree gets an id, not only its root: a child
        // without one could be neither selected nor told apart.
        const withIds = (node: FieldDefinition): FieldDefinition => ({
          ...node,
          id: node.id || generateId(),
          ...(node.children ? { children: node.children.map(withIds) } : {}),
        });
        const withId = withIds(field);
        // Every field gets a data key up front, so submissions are usable
        // without the author having to think about it.
        const named = nameSubtree(withId, state.schema);
        const fields = insertWithRules(state.schema.fields, named, target, generateId);
        commit({ ...state.schema, fields });
        set({ selectedFieldId: named.id, selectionSource: 'insert' });
        noteChange('add', named);
      },

      placeField: (fieldId, target) => {
        const state = get();
        const sourcePath = findPath(state.schema.fields, fieldId);
        if (!sourcePath) return;
        const field = getAtPath(state.schema.fields, sourcePath);
        if (!field) return;

        // A container cannot move into itself or its own descendants.
        const destinationId =
          'anchorId' in target ? target.anchorId : target.parentId;
        if (
          destinationId &&
          (destinationId === fieldId ||
            flattenFields(field.children ?? []).some((c) => c.id === destinationId))
        ) {
          return;
        }

        // Remove first, then resolve the destination against the resulting
        // tree, so neither an index nor an anchor is ever stale. A destination
        // that is not there leaves the field where it was: the source used to
        // be removed and committed before anyone checked, deleting the field.
        const without = removeAtPath(state.schema.fields, sourcePath);
        if (!resolveTarget(without, target)) return;
        const fields = insertWithRules(without, field, target, generateId);
        commit({ ...state.schema, fields });
      },

      addField: (field, index) => get().insertField(field, { parentId: null, index }),

      addFieldToContainer: (containerId, field, position) =>
        get().insertField(field, { parentId: containerId, index: position }),

      removeField: (fieldId) => {
        const state = get();
        const path = findPath(state.schema.fields, fieldId);
        if (!path) return;

        // A Tabs keeps a tab, a Wizard a step, a Columns a column: they show
        // only children of those types, and with none they are an empty box
        // that cannot be filled. The inspector kept the last one; deleting it
        // from the canvas or the tree emptied the container.
        const parent = path.length > 1 ? getAtPath(state.schema.fields, path.slice(0, -1)) : undefined;
        if (parent && componentRegistry.get(parent.type)?.allowedChildTypes?.length && (parent.children?.length ?? 0) <= 1) {
          return;
        }

        const fields = removeAtPath(state.schema.fields, path);
        commit({ ...state.schema, fields });
        noteChange('delete', getAtPath(state.schema.fields, path));
        // The selection went with the field — or with the container it was in,
        // which left the inspector on a field that no longer existed.
        if (state.selectedFieldId && !findPath(fields, state.selectedFieldId)) {
          set({ selectedFieldId: null, selectionSource: null });
        }
      },

      updateField: (fieldId, updates) => {
        withField(
          fieldId,
          (field) => {
            const next: Record<string, unknown> = { ...field, ...updates };
            // A key set to `undefined` is unset, not kept with no value.
            for (const [key, value] of Object.entries(updates)) if (value === undefined) delete next[key];
            return next as unknown as FieldDefinition;
          },
          `update:${fieldId}`
        );
      },

      updateFieldProps: (fieldId, props) => {
        withField(
          fieldId,
          (field) => {
            const next = { ...field.props, ...props };
            // A prop set to `undefined` means "unset", not "present but empty" —
            // the Style tab clears `row` that way to hand a field back to the
            // width flow. Leaving the key behind with an undefined value makes
            // `'row' in props` true, which reads as still-set to anything
            // checking for the key rather than the value.
            for (const [key, value] of Object.entries(props)) {
              if (value === undefined) delete next[key];
            }
            return { ...field, props: next };
          },
          `props:${fieldId}`
        );
      },

      renameField: (fieldId, name) => {
        const state = get();
        const problem = nameProblem(state.schema, fieldId, name);
        if (problem) return problem;
        const path = findPath(state.schema.fields, fieldId);
        if (!path) return null;
        const previous = getAtPath(state.schema.fields, path)?.name;
        let fields = updateAtPath(state.schema.fields, path, (field) => ({ ...field, name }));
        // Rules, actions and expressions that named the field by its old name
        // follow it to the new one.
        if (previous && previous !== name) fields = renameReferences(fields, fieldId, previous, name);
        commit({ ...state.schema, fields }, `rename:${fieldId}`);
        return null;
      },

      moveFieldTo: (fieldId, target) => get().placeField(fieldId, target),

      nudgeField: (fieldId, direction) => {
        const { fields } = get().schema;
        const path = findPath(fields, fieldId);
        if (!path) return;
        const parent = path.length > 1 ? getAtPath(fields, path.slice(0, -1)) : null;
        const siblings = parent ? (parent.children ?? []) : fields;
        const neighbour = siblings[path[path.length - 1] + (direction === 'up' ? -1 : 1)];
        if (!neighbour) return;
        get().placeField(fieldId, {
          anchorId: neighbour.id,
          position: direction === 'up' ? 'before' : 'after',
        });
      },

      duplicateField: (fieldId) => {
        const state = get();
        const path = findPath(state.schema.fields, fieldId);
        if (!path) return;

        const field = getAtPath(state.schema.fields, path);
        if (!field) return;

        // The copy's rules and expressions read the copy's own fields: a
        // duplicated Address section used to follow the original's inputs.
        const clone = pointCopyAtItself(field, cloneFieldTree(field, generateId, state.schema));
        // Insert directly after the original, at its own depth.
        const target = [...path];
        target[target.length - 1] += 1;

        const fields = insertAtPath(state.schema.fields, target, clone);
        commit({ ...state.schema, fields });
        set({ selectedFieldId: clone.id, selectionSource: 'insert' });
        noteChange('duplicate', clone);
      },

      copyField: (fieldId) => {
        const state = get();
        const path = findPath(state.schema.fields, fieldId);
        if (!path) return;
        const field = getAtPath(state.schema.fields, path);
        if (!field) return;
        set({ clipboard: field });
        lastCopied = field;
        onSystemClipboard = false;
      },

      pasteField: (target, field) => {
        const state = get();
        const source = field ?? state.clipboard;
        if (!source) return;

        const clone = pointCopyAtItself(source, cloneFieldTree(source, generateId, state.schema));

        // Placed like a palette click and under the same structural rules.
        // It was appended at the root whatever was selected, so a pasted Tab,
        // Column or Wizard Step became an orphan that rendered nothing.
        const destination: InsertTarget =
          typeof target === 'string'
            ? { parentId: target }
            : (target ?? clickInsertTarget(state.schema.fields, state.selectedFieldId, state.selectionSource));
        const fields = insertWithRules(state.schema.fields, clone, destination, generateId);

        commit({ ...state.schema, fields });
        set({ selectedFieldId: clone.id, selectionSource: 'insert' });
        noteChange('paste', clone);
      },

      setFieldLayout: (fieldId, layout) => {
        withField(
          fieldId,
          (field) => ({ ...field, props: { ...field.props, ...layout } }),
          `layout:${fieldId}`
        );
      },

      selectField: (fieldId) => {
        set({ selectedFieldId: fieldId, selectionSource: fieldId ? 'user' : null });
      },

      togglePreviewMode: () => {
        set({ isPreviewMode: !get().isPreviewMode });
      },

      openPreviewPanel: () => {
        set({ showPreviewPanel: true });
      },

      closePreviewPanel: () => {
        set({ showPreviewPanel: false });
      },

      setDeviceView: (view) => {
        set({ deviceView: view });
      },

      undo: () => {
        const state = get();
        if (state.historyIndex <= 0) return;
        const newIndex = state.historyIndex - 1;
        // Break coalescing, so a fresh edit after undo starts a new entry.
        lastCommit = { key: null, at: 0, index: -1 };
        set({
          schema: state.history[newIndex],
          historyIndex: newIndex,
          canUndo: newIndex > 0,
          canRedo: true,
          revision: state.revision + 1,
          isDirty: true,
          ...selectionIn(state.history[newIndex], state),
        });
        saveDraft(state.history[newIndex]);
        noteChange('undo');
      },

      redo: () => {
        const state = get();
        if (state.historyIndex >= state.history.length - 1) return;
        const newIndex = state.historyIndex + 1;
        lastCommit = { key: null, at: 0, index: -1 };
        set({
          schema: state.history[newIndex],
          historyIndex: newIndex,
          canUndo: true,
          canRedo: newIndex < state.history.length - 1,
          revision: state.revision + 1,
          isDirty: true,
          ...selectionIn(state.history[newIndex], state),
        });
        saveDraft(state.history[newIndex]);
        noteChange('redo');
      },

      addValidationRule: (fieldId, rule) => {
        withField(fieldId, (field) => ({
          ...field,
          validation: [...(field.validation ?? []), rule],
        }));
      },

      removeValidationRule: (fieldId, ruleIndex) => {
        withField(fieldId, (field) => ({
          ...field,
          validation: (field.validation ?? []).filter((_, i) => i !== ruleIndex),
        }));
      },

      updateValidationRule: (fieldId, ruleIndex, updates) => {
        withField(
          fieldId,
          (field) => ({
            ...field,
            validation: (field.validation ?? []).map((rule, i) =>
              i === ruleIndex ? { ...rule, ...updates } : rule
            ),
          }),
          `validation:${fieldId}:${ruleIndex}`
        );
      },

      addConditionalRule: (fieldId, rule) => {
        withField(fieldId, (field) => ({
          ...field,
          conditions: [...(field.conditions ?? []), rule],
        }));
      },

      removeConditionalRule: (fieldId, ruleIndex) => {
        withField(fieldId, (field) => ({
          ...field,
          conditions: (field.conditions ?? []).filter((_, i) => i !== ruleIndex),
        }));
      },

      updateConditionalRule: (fieldId, ruleIndex, updates) => {
        withField(
          fieldId,
          (field) => ({
            ...field,
            conditions: (field.conditions ?? []).map((rule, i) =>
              i === ruleIndex ? { ...rule, ...updates } : rule
            ),
          }),
          `condition:${fieldId}:${ruleIndex}`
        );
      },

      importSchema: (json) => {
        if (json.length > MAX_IMPORT_BYTES) {
          throw coded('That file is too large to be a form (over 5 MB).', 'too-large');
        }
        let parsed: FormSchema;
        try {
          // A generated React file pasted back in, or JSON.
          parsed = JSON.parse(schemaFromPastedText(json)) as FormSchema;
        } catch {
          throw coded('Not valid JSON, or a file the designer generated', 'not-json');
        }

        // Checked before replacing the canvas — the old version parsed with
        // no checks, so pasting anything JSON-shaped wiped the form, and a
        // schema with duplicate ids or shapeless fields broke the designer.
        const prepared = prepare(parsed);
        const problem = schemaErrors(parsed);
        if (problem) throw coded(`This schema has problems: ${problem}`, 'problems', problem);
        commit(prepared);
        set({ selectedFieldId: null });
      },

      exportSchema: () => JSON.stringify(get().schema, null, 2),

      clearCanvas: () => {
        commit({ ...get().schema, fields: [] });
        set({ selectedFieldId: null });
      },

      resetDraft: () => {
        // A save still pending wrote the discarded form back afterwards.
        cancelSave();
        if (typeof window !== 'undefined') removeDraft(storageKey);
        lastCommit = { key: null, at: 0, index: -1 };
        offered = undefined;
        set((state) => ({
          draftOffer: null,
          schema: defaultSchema,
          selectedFieldId: null,
          history: [defaultSchema],
          historyIndex: 0,
          canUndo: false,
          canRedo: false,
          // The user discarded their form: a change the host should hear of.
          revision: state.revision + 1,
          isDirty: true,
        }));
      },

      restoreDraft: () => {
        if (!autosave) return false;
        const draft = loadDraft(storageKey);
        if (!draft) return false;
        const meta = readMeta(storageKey);
        lastCommit = { key: null, at: 0, index: -1 };
        savedBase = meta?.base;
        // The user's form back with a fresh history — and a change the host
        // hears of: it was never told of the draft's edits, and a host
        // saving on `onChange` kept the form it had over the one on screen.
        // Unsaved unless it is the form as last saved.
        set((state) => ({
          schema: draft,
          selectedFieldId: null,
          selectionSource: null,
          history: [draft],
          historyIndex: 0,
          canUndo: false,
          canRedo: false,
          revision: state.revision + 1,
          isDirty: !meta?.base || meta.base !== fingerprint(draft),
        }));
        return true;
      },

      offerDraft: () => {
        if (!autosave || typeof window === 'undefined') return false;
        const meta = readMeta(storageKey);
        // Only a draft of this very version of the form is newer than it.
        // `initialSchema` with a `storageKey` never restored one: the draft
        // was read only when the host opened no form.
        const open = fingerprint(get().schema);
        if (!meta?.base || meta.base !== open) return false;
        const draft = loadDraft(storageKey);
        if (!draft || fingerprint(draft) === open) return false;
        offered = draft;
        set({ draftOffer: { savedAt: meta.savedAt } });
        return true;
      },

      acceptDraft: () => {
        if (!offered) return;
        const draft = offered;
        offered = undefined;
        // Undoable, back to the host's form, and reported like any edit.
        commit(draft);
        set({ draftOffer: null, selectedFieldId: null, selectionSource: null });
      },

      declineDraft: () => {
        const offer = get().draftOffer;
        offered = undefined;
        if (!offer) return;
        // Not a draft written since — the user's edits to the open form.
        if (typeof window !== 'undefined' && !pending && readMeta(storageKey)?.savedAt === offer.savedAt) removeDraft(storageKey);
        set({ draftOffer: null });
      },

      cancelDraftSave: cancelSave,

      flushDraft: () => {
        if (!autosave || typeof window === 'undefined') return false;
        const schema = pending ?? get().schema;
        cancelSave();
        return writeDraft(schema);
      },

      flushPendingDraft: () => {
        if (!pending) return;
        const schema = pending;
        cancelSave();
        writeDraft(schema);
      },
    };
  });
  if (autosave) draftKeys.set(store, storageKey);
  return store as BuilderStore;
}

/** The key each autosaving store keeps its draft under. */
const draftKeys = new WeakMap<BuilderStore, string>();
/** The stores of the designers on the page, by the key their drafts go under. */
const liveKeys = new Map<string, BuilderStore[]>();

/**
 * Note that a designer with `store` is on the page, and say so when another
 * designer's drafts already go under the same key: each overwrote the
 * other's, and both opened whichever was written last. Returns the release.
 */
export function claimDraftKey(store: BuilderStore): () => void {
  const key = draftKeys.get(store);
  if (key === undefined) return () => undefined;
  const holders = liveKeys.get(key) ?? [];
  if (holders.some((other) => other !== store)) {
    console.warn(
      `[KraftWizard] Two designers on this page autosave their drafts under one key, "${key}", and each overwrites the other's. Give each its own storageKey, or turn autosave off.`
    );
  }
  liveKeys.set(key, [...holders, store]);
  return () => {
    const rest = liveKeys.get(key) ?? [];
    const at = rest.indexOf(store);
    if (at >= 0) rest.splice(at, 1);
    if (!rest.length) liveKeys.delete(key);
  };
}

/** The field last copied in any designer on the page. */
let lastCopied: FieldDefinition | null = null;
/** Whether that copy also reached the system clipboard. */
let onSystemClipboard = false;

/**
 * The field last copied in any designer on this page, for another to
 * paste, and whether it is on the system clipboard too — where it is, what
 * the clipboard holds now is the user's latest copy.
 */
export const pageCopy = () => ({ field: lastCopied, onSystemClipboard });
/** Note that the last copy reached the system clipboard. */
export const copiedToSystem = () => void (onSystemClipboard = true);
/** Forget the page's copy (for tests). */
export const forgetPageCopy = () => void ((lastCopied = null), (onSystemClipboard = false));

const CLIP_MARK = 'kwfField';

/** A field as the system clipboard holds it: JSON, marked as a designer's field. */
export const fieldToText = (field: FieldDefinition) => JSON.stringify({ [CLIP_MARK]: 1, field });

/**
 * A field from the system clipboard — copied in another designer, another
 * tab, or before a reload — or `null` when the text is not one, or not a
 * sound one.
 */
export function fieldFromText(text: string): FieldDefinition | null {
  if (!text.includes(CLIP_MARK) || text.length > MAX_IMPORT_BYTES) return null;
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const field = parsed?.[CLIP_MARK] === 1 ? (parsed.field as FieldDefinition) : null;
    if (!field || typeof field !== 'object' || typeof field.type !== 'string') return null;
    if (schemaErrors({ id: 'clipboard', version: '1', fields: [field] })) return null;
    return migrateFields([field])[0] ?? null;
  } catch {
    return null;
  }
}

/** Remove the autosaved draft at `storageKey` — when its user signs out, say. */
export function clearBuilderDraft(storageKey: string = DEFAULT_STORAGE_KEY): void {
  if (typeof window === 'undefined') return;
  removeDraft(storageKey);
}

/** The store of designer parts used outside any `<FormBuilder>` or `<BuilderStoreProvider>`. */
const defaultStore = internals(createBuilderStore());

const BuilderStoreContext = createContext<BuilderStore | null>(null);

/** Gives the designer parts inside it a store; `<FormBuilder>` provides its own. */
export const BuilderStoreProvider = BuilderStoreContext.Provider;

/** The store of the designer this component is part of. */
export function useBuilderStoreApi(): BuilderStore {
  return useContext(BuilderStoreContext) ?? defaultStore;
}

/** `useBuilderStore`: a hook, with a selector or without. */
export type UseBuilderStore = {
  (): BuilderState;
  <T>(selector: (state: BuilderState) => T, equalityFn?: (a: T, b: T) => boolean): T;
};

const wholeState = (state: BuilderState) => state;

/**
 * State from the designer this component is part of, like any zustand hook.
 *
 * It also carried the store methods (`getState`, `setState`, `subscribe`)
 * of a store no `<FormBuilder>` uses — each makes its own — so
 * `useBuilderStore.getState()` read and changed nothing on screen. To reach
 * a designer from outside, make its store with `createBuilderStore()` and
 * pass it as `store`.
 */
export const useBuilderStore: UseBuilderStore = function useBuilderStore<T>(
  selector?: (state: BuilderState) => T,
  equalityFn?: (a: T, b: T) => boolean
) {
  return useStoreWithEqualityFn(useBuilderStoreApi(), (selector ?? wholeState) as (state: BuilderState) => T, equalityFn);
};

/**
 * Some of the designer's state, re-rendering only when one of those keys
 * changes (compared shallowly). `useBuilderStore()` with no selector
 * subscribes to everything, and the toolbar, every tree row and the
 * inspector's sub-editors used it — so each keystroke in a property
 * re-rendered the whole designer, actions-only components included.
 */
export function useBuilderState<K extends keyof BuilderState>(...keys: K[]): Pick<BuilderState, K> {
  return useStoreWithEqualityFn(
    useBuilderStoreApi(),
    (state) => {
      const picked = {} as Pick<BuilderState, K>;
      for (const key of keys) picked[key] = state[key];
      return picked;
    },
    shallow
  );
}

/**
 * The hook together with the store designer parts use outside any provider,
 * internals included: what this package's own tests drive. Not exported
 * from the package.
 */
export default Object.assign(
  (<T>(selector?: (state: BuilderState) => T) => useBuilderStore(selector as (state: BuilderState) => T)) as UseBuilderStore,
  defaultStore
);
