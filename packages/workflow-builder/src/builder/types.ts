/**
 * The public props and handle of `<WorkflowBuilder>`. They follow the
 * prototype kit's `KWWorkflowBuilder.mount` options one for one, so a host
 * built against the kit moves over by renaming `mount(el, opts)` to JSX.
 */
import type { ModelAdapter } from '../ai/types';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import type {
  AuthSchemeId,
  RunEvent,
  RunRecord,
  StepHandler,
  SampleHandler,
  StepRegistry,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
} from '@kraftwizard/workflow-core';
import type { HostIssue } from '../editor/store';
import type { FormSchemaLike } from './inspector/form-output';
import type { Locale, Messages } from '../i18n';

/** What the person using the editor may do. Each defaults to `true`. */
export interface Permissions {
  /** Change the workflow. Without it the editor is read-only. */
  edit: boolean;
  /** Start test runs. */
  test: boolean;
  /** Publish, make a version active, roll back. */
  publish: boolean;
  /** Retry, cancel, pause, resume and decide runs in the run inspector. */
  actOnRuns: boolean;
  /** See production runs: the run list, the run inspector, and the runs waiting on a step when publishing. */
  viewRuns?: boolean;
}

/**
 * Who the editor is working for, as the host set it: every host
 * loader receives it, so one set of loaders can serve every tenant. The
 * editor only passes it on.
 */
export interface HostContext {
  tenantId?: string;
  userId?: string;
  [key: string]: unknown;
}

/** Parts of the editor a host can turn off. Each defaults to `true`. */
export interface Features {
  liveTestRuns: boolean;
  versions: boolean;
  templates: boolean;
  importExport: boolean;
  copyPaste: boolean;
  autoLayout: boolean;
  duplicate: boolean;
  delete: boolean;
  testRuns: boolean;
  /** Sticky notes and groups on the canvas. */
  notes: boolean;
  /** Pausing test runs before chosen steps. */
  breakpoints: boolean;
  /** Saved test cases, and running them before publishing. */
  testCases: boolean;
  /** The copilot, when the host passes a `model`. */
  copilot: boolean;
}

/** A toolbar control the host can hide. */
export type ToolbarItem = 'undo' | 'zoom' | 'tidy' | 'problems' | 'run' | 'more' | 'save' | 'publish';

/** A button the host adds to the toolbar. */
export interface ToolbarExtra {
  label: string;
  icon?: string;
  tip?: string;
  onClick: () => void;
}

/**
 * What `onTestRun` receives for a live test run: the definition, the test
 * input, and the chosen outcomes and pinned outputs.
 */
export interface TestRunRequest {
  definition: WorkflowDefinition;
  input: unknown;
  outcomes: Record<string, string>;
  pins: Record<string, unknown>;
  mode: 'live';
  /** Steps to pause before; pass them on to `runtime.test`. */
  breakpoints: string[];
}

/** A published version, as the host's `versions()` returns it for the Versions panel. */
export interface VersionInfo {
  version: number;
  by?: string;
  at?: string;
  note?: string;
  active?: boolean;
  definition: WorkflowDefinition;
}

/** A step waiting runs sit at that a new version removes or changes. */
export interface InFlightWarning {
  nodeId: string;
  change: 'removed' | 'changed';
  runs: number;
  versions: Array<number | null>;
}

/** Someone editing, as co-editing shows them. */
export interface Collaborator {
  id: string;
  name: string;
  /** Any CSS colour; one is picked from the ID without it. */
  color?: string;
}

/** A comment on a step, or on the workflow when `nodeId` is null. */
export interface WorkflowComment {
  id: string;
  nodeId: string | null;
  author: Collaborator;
  text: string;
  at: string;
  /** The comment it answers, for a thread. */
  replyTo?: string;
  resolved?: boolean;
}

/** One register's new value in a live edit: a path into the definition, its value, and when, by Lamport clock. */
export interface CollabOp {
  path: string[];
  value?: unknown;
  clock: number;
  client: string;
}

/**
 * What co-editors send each other through the host's {@link CollabAdapter}
 *: a hello and the state that answers it, edits, presence, leaving,
 * and comments. Plain JSON, so any transport carries it.
 */
export type CollabMessage =
  | { type: 'hello'; from: string; user: Collaborator }
  | { type: 'state'; from: string; to: string; ops: CollabOp[]; comments: WorkflowComment[] }
  | { type: 'ops'; from: string; ops: CollabOp[] }
  | { type: 'presence'; from: string; user: Collaborator; selection: string[] }
  | { type: 'leave'; from: string }
  | { type: 'comment'; from: string; comment: WorkflowComment };

/** A joined room: send a message to everyone else in it, or leave. */
export interface CollabConnection {
  send(message: CollabMessage): void;
  leave(): void;
}

/**
 * The host's transport for co-editing — a WebSocket, a realtime
 * service, anything that delivers a room's messages to its other members.
 * The editor merges edits itself; the transport only carries them. Keep
 * comments if they should outlast the session: they pass through as
 * `comment` messages. `createMemoryCollab()` is an in-page fake.
 */
export interface CollabAdapter {
  join(room: string, onMessage: (message: CollabMessage) => void): CollabConnection | Promise<CollabConnection>;
}

/** What `onSave` rejects with when someone else saved first. */
export interface SaveConflict {
  conflict: true;
  theirs?: WorkflowDefinition;
  revision?: string | number;
  by?: string;
  at?: string;
}

/**
 * Steps saved to reuse: a selection, with its settings and the
 * connections between its steps. The editor makes one when someone saves a
 * selection and hands it to `onSaveSnippet`; the host stores it and passes
 * its snippets back in `snippets`. Inserting one gives its steps new IDs, as
 * pasting does.
 */
export interface WorkflowSnippet {
  id: string;
  name: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  /** The definition format version it was saved in, so an older snippet is migrated when it's inserted. */
  schemaVersion: number;
  /** When it was saved, as an ISO date. */
  createdAt?: string;
}

/** One option a {@link DataSource} returns: the label shown and the value saved. */
export interface Option {
  label: string;
  value: string;
}

/**
 * An app connection as the editor lists it in a step's connection picker. The
 * credentials stay with the host.
 */
export interface Connection {
  id: string;
  label: string;
  via?: string;
  status?: 'ok' | 'needs_reauth';
}

/**
 * How the editor lists the tenant's connections of a type and asks the host to
 * add, reconnect or test one.
 */
export interface ConnectionsAdapter {
  list(type: string, context?: HostContext): Promise<Connection[]>;
  /**
   * "New connection" and "Reconnect", when the host passes no
   * `onRequestConnection`. Resolve with the connection made, or `'pending'`
   * for a sign-in that leaves the page: call the handle's
   * `connectionReady` with the step and field when the person is back.
   */
  request?(type: string, options: { reconnect?: string; stepId?: string; field?: string; context?: HostContext }): Promise<Connection | null | 'pending'>;
  /**
   * Makes a connection from the editor's own New connection dialog,
   * which it opens when the host has no flow of its own (neither
   * `onRequestConnection` nor `request`). The dialog draws the fields of
   * the connection type's auth schemes (`AUTH_SCHEMES`,
   * `BUILT_IN_CONNECTIONS`); the values, secrets included, come here and
   * never into the definition. For an OAuth 2 scheme, run the
   * provider's sign-in with them.
   */
  create?(connection: NewConnection, context?: HostContext): Promise<Connection | null>;
  test?(connection: Connection, context?: HostContext): Promise<{ ok: boolean; message?: string }>;
}

/** What the New connection dialog gives `ConnectionsAdapter.create`. */
export interface NewConnection {
  /** The kind of connection, as the step's setting names it, such as `slack`. */
  type: string;
  /** The auth scheme chosen. */
  auth: AuthSchemeId;
  /** The name the person gave it. */
  label: string;
  /** The scheme's fields by name, such as `token`: secrets included, for your credentials store. */
  values: Record<string, string>;
  /** The connection being re-authorised, for Reconnect. */
  reconnect?: string;
}

/**
 * What `onRequestConnection` receives: the kind of connection, the
 * step and setting asking, and the connection to re-authorise, if that's what
 * was asked. Keep `stepId` and `field` through a sign-in that leaves the page
 * (an OAuth `state`), for `connectionReady`.
 */
export interface ConnectionRequest {
  type: string;
  stepId: string;
  field?: string;
  reconnect?: string;
  context?: HostContext;
}

/**
 * Loads the options of a settings field with a `source`, such as Slack
 * channels, for the step's connection and settings.
 */
export type DataSource = (context: { connection?: string; settings: Record<string, unknown>; stepType: string; context?: HostContext }) => Promise<Option[]>;

/** The names of the events `onEvent` receives (the kit's `wb.on`). */
export type BuilderEventName =
  | 'change'
  | 'save'
  | 'publish'
  | 'select'
  | 'validate'
  | 'dirty'
  | 'conflict'
  | 'error'
  | 'connection:request'
  | 'run:start'
  | 'run:step'
  | 'run:end';

/**
 * The props of `<WorkflowBuilder>`: the definition, licence key,
 * permissions and features, and the host's callbacks for saving, publishing,
 * versions, test runs and connections.
 */
export interface WorkflowBuilderProps {
  /** The definition to edit. Read once on mount; use the handle's `setDefinition` to replace it. */
  definition?: WorkflowDefinition;
  /** Commercial licence key (Workflow or Suite). Without one the editor shows an evaluation badge off localhost. */
  licenseKey?: string;
  /** `full` adds Save and Publish; `embedded` leaves them to the host. */
  chrome?: 'full' | 'embedded';
  height?: number | string;
  /** `inherit` (the default) follows the host page's background or `color-scheme`, not the system's. */
  theme?: 'inherit' | 'light' | 'dark';
  /** Accent colour, any CSS colour. Defaults to the Workflow jade. */
  accent?: string | null;
  /** What the mouse wheel does on the canvas: scroll the page (zoom with Ctrl/⌘), or pan. */
  wheel?: 'page' | 'pan';
  className?: string;

  /** Step manifests, built-in and the host's own. Defaults to the built-ins. */
  registry?: StepRegistry;
  /** Step types or whole groups this account may use. */
  allowedSteps?: readonly string[] | null;
  permissions?: Partial<Permissions>;
  readOnly?: boolean;
  features?: Partial<Features>;
  toolbar?: { hide?: ToolbarItem[]; extra?: ToolbarExtra[] };
  locale?: Locale;
  /**
   * The host's model, for the copilot: it drafts a workflow or an edit
   * from a description, for the person to review and apply as one undoable
   * change. The editor never calls a model provider itself.
   */
  model?: ModelAdapter;
  /** Overrides any UI string, e.g. `{ 'term.workflow': 'automation' }`, or a whole language pack from `./locales/<code>`. */
  messages?: Messages;
  /** Text direction. Defaults to right to left for Arabic and Hebrew, left to right otherwise. */
  dir?: 'ltr' | 'rtl';

  sampleInput?: unknown;
  sampleLabel?: string;
  showRunPanel?: boolean;
  /** Dry runs: handlers for the host's own step types (built-in samples cover the rest). */
  handlers?: Record<string, StepHandler>;
  /** Dry runs: sample outputs by step type. */
  samples?: Record<string, SampleHandler>;
  /** Turns on live test runs (Q3): the host runs the workflow for real, in test mode. */
  onTestRun?: (request: TestRunRequest, context: { onEvent: (event: RunEvent) => void; signal: AbortSignal }) => Promise<RunRecord>;
  onSampleInputChange?: (input: unknown | null) => void;
  /**
   * Continues a live test run paused at a breakpoint, or stops it:
   * call `runtime.continueTest(tenantId, run.id, { stop: action === 'stop', onEvent })`.
   */
  onContinueTestRun?: (run: RunRecord, action: 'continue' | 'stop', context: { onEvent: (event: RunEvent) => void; signal: AbortSignal }) => Promise<RunRecord>;
  /** Publishing runs the saved test cases first and needs every one to pass. */
  requireTestCases?: boolean;

  revision?: string | number | null;
  /** Save the draft. Reject with a {@link SaveConflict} when someone else saved first. */
  onSave?: (definition: WorkflowDefinition, context: { baseRevision: string | number | null; force: boolean }) => Promise<{ revision?: string | number } | void> | void;
  /**
   * Milliseconds to wait for `onSave` before giving up: Save works
   * again and the editor says the changes may not be saved. An answer that
   * comes later still marks them saved. Default 30 000; 0 waits for ever.
   */
  saveTimeout?: number;
  /**
   * A save that failed or timed out (`error.name` is `SaveTimeoutError`), not
   * a conflict. The editor shows it until a save goes through.
   */
  onSaveError?: (error: unknown, context: { definition: WorkflowDefinition; timedOut: boolean }) => void;
  onPublish?: (definition: WorkflowDefinition, context: { note: string; baseRevision: string | number | null }) => Promise<{ version?: number; revision?: string | number } | void>;
  /**
   * Before publishing: the steps waiting runs sit at that this
   * definition removes or changes — call `runtime.inFlight(tenantId, workflowId, definition)`.
   * The publish dialog lists them.
   */
  inFlight?: (definition: WorkflowDefinition, context?: HostContext) => Promise<InFlightWarning[]>;
  onDirtyChange?: (dirty: boolean) => void;
  /**
   * Every change to the definition, and where it came from: `user`
   * (an edit, undo or redo), `load` (`setDefinition`, the element's
   * `definition`) or `remote` (a co-editor).
   */
  onChange?: (definition: WorkflowDefinition, context: { source: 'user' | 'load' | 'remote' }) => void;
  /** Milliseconds `onChange` waits for the edits to stop, then gets the latest definition once. 0, the default, calls it on every change. */
  changeDebounce?: number;
  /**
   * Before steps or connections are deleted, from any key, button or the
   * handle: `false`, or a promise of `false`, keeps them.
   */
  onBeforeDelete?: (target: { steps: WorkflowNode[]; edges: WorkflowEdge[] }) => boolean | void | Promise<boolean | void>;

  versions?: (context?: HostContext) => Promise<VersionInfo[]>;
  onRestoreVersion?: (version: VersionInfo) => void;
  onActivateVersion?: (version: VersionInfo) => Promise<void> | void;
  onDeactivateVersion?: (version: VersionInfo) => Promise<void> | void;
  /** The environments a version can be promoted between, such as development, staging and production. */
  environments?: Array<{ id: string; label: string }>;
  /** The environment this editor works in: its ID in `environments`. */
  environment?: string;
  /**
   * Copies a version to another environment: on the server,
   * `promote(version.definition, { connections })` maps its connections, then
   * publish and activate it there.
   */
  onPromote?: (version: VersionInfo, environment: string) => Promise<void> | void;

  /** The host's templates, or a loader for them, called when the Templates panel opens. */
  templates?: WorkflowDefinition[] | ((context?: HostContext) => Promise<WorkflowDefinition[]>);
  /** Saved steps to insert, from the host's storage: offered in the command palette (Ctrl/⌘ K). */
  snippets?: WorkflowSnippet[];
  /** Saves a selection as a snippet: store it and pass it back in `snippets`. Without it, there's no Save as snippet. */
  onSaveSnippet?: (snippet: WorkflowSnippet) => Promise<void> | void;
  dataSources?: Record<string, DataSource>;
  /**
   * The schema of one of the host's forms, by the ID its `forms` data source
   * gives: a form trigger's variables, autocomplete and generated
   * test input then list that form's fields with their types. Return
   * nothing for a form it doesn't know, and pass a new function when the
   * forms change.
   */
  formSchema?: (formId: string) => FormSchemaLike | null | undefined;
  connections?: ConnectionsAdapter;
  /**
   * "New connection" and "Reconnect" in a step's connection field:
   * open your own flow, then resolve with the connection made, or nothing.
   * The field's list loads again from `connections.list` either way, and the
   * step stores only the connection's ID. For a sign-in that leaves the page
   * — an OAuth redirect, a new tab — resolve with `'pending'`, and call the
   * handle's `connectionReady` when it's done.
   */
  onRequestConnection?: (request: ConnectionRequest) => Promise<Connection | null | void | 'pending'> | Connection | null | void | 'pending';
  /**
   * The address each webhook trigger answers at, when your app assigns them:
   * the trigger then shows it read-only, with Copy, in place of its `path`. Return nothing for a trigger with no address yet.
   */
  webhookUrl?: (info: { workflowId: string; stepId: string; context?: HostContext }) => string | null | undefined;
  /** Settings your app fills itself, hidden from the editor, by step type: `{ 'trigger.webhook': ['path'] }`. Their values stay as they are. */
  hiddenSettings?: Readonly<Record<string, readonly string[]>>;
  /** Who the editor works for: passed to every loader — connections, data sources, versions, templates and in-flight runs. */
  context?: HostContext;
  env?: Record<string, unknown>;
  secrets?: string[];
  /**
   * Co-editing, presence and comments: the host's transport, who is
   * editing, and the room (the workflow's ID by default). Everyone joins from
   * the same saved definition; edits since merge live.
   */
  collab?: { adapter: CollabAdapter; me: Collaborator; room?: string };
  /** Data paths masked in Input/Output, e.g. `form.phone`. */
  sensitive?: string[];
  /** Extra fields in the workflow Settings panel, saved under `settings.host`. */
  workflowFields?: FieldDefinition[];
  /** The host's own rules; their issues join the builder's. Keep it fast. */
  validate?: (definition: WorkflowDefinition) => HostIssue[];

  /** The first selected step on every change of it, and `null` when nothing is selected any more. */
  onSelect?: (stepId: string | null) => void;
  onValidate?: (issues: Array<{ nodeId?: string; field?: string; message: string; level: 'error' | 'warning'; code: string }>) => void;
  /**
   * Something went wrong that the editor survived, by `area`: a host callback
   * or rule that threw (`validate`, `onSave`, `dataSource:<name>`…), or a part
   * of the editor that failed to draw (`node`, `inspector`, `panel`) or to
   * load (`chunk`). Those show “This part of the editor hit an error” and
   * Retry (`err.part`, `err.retry` in `messages`) in place of that part; `id`
   * is the step, panel or dialog. Without it, errors go to `console.error`.
   */
  // The union keeps editor hints for the editor's own areas while any string is allowed.
  // eslint-disable-next-line @typescript-eslint/ban-types
  onError?: (error: { area: 'node' | 'inspector' | 'panel' | 'chunk' | (string & {}); error: unknown; id?: string }) => void;
  onOpenDocs?: (url: string) => void;
  /** Every builder event, by name (the kit's `wb.on`). */
  onEvent?: (name: BuilderEventName, payload: unknown) => void;
}

/**
 * The imperative handle of `<WorkflowBuilder>`, through its `ref`: get or
 * replace the definition, save, publish, validate and run tests.
 */
export interface WorkflowBuilderHandle {
  getDefinition(): WorkflowDefinition;
  setDefinition(definition: WorkflowDefinition, options?: { silent?: boolean; sampleInput?: unknown; revision?: string | number | null }): void;
  /**
   * Replaces the definition as one edit the person can undo, like any edit
   * made in the editor: it marks the editor dirty and keeps the revision, so
   * your own save saves it. Nothing is saved, and a test run carries on.
   */
  applyDefinition(definition: WorkflowDefinition): void;
  testRun(mode?: 'dry' | 'live'): Promise<RunRecord | null>;
  fit(): void;
  validate(): Array<{ nodeId?: string; field?: string; message: string; level: 'error' | 'warning'; code: string }>;
  select(stepId: string | null): void;
  focus(): void;
  isDirty(): boolean;
  markSaved(revision?: string | number | null): void;
  setRevision(revision: string | number | null): void;
  save(): Promise<boolean>;
  publish(): Promise<boolean>;
  setTestInput(input: unknown): void;
  reloadVersions(): void;
  undo(): void;
  redo(): void;
  /** Whether undo and redo have anything to do. */
  canUndo(): boolean;
  canRedo(): boolean;
  /** The selected step IDs, the one the inspector shows first. */
  getSelection(): string[];
  /** The canvas's pan and zoom, and moving it (`duration` in ms animates). */
  getViewport(): { x: number; y: number; zoom: number };
  setViewport(viewport: { x: number; y: number; zoom: number }, options?: { duration?: number }): void;
  /**
   * Adds a step, as the library does: after `after` (on `port`), or at a
   * canvas point. Its ID, or null when it can't (read-only, a type this
   * account may not use, a second trigger).
   */
  addStep(type: string, where?: { after?: string; port?: string; at?: { x: number; y: number } }): string | null;
  /** Changes a step's name, settings (replaced whole) or disabled flag, as one undo step. False when there's no such step or the editor is read-only. */
  updateStep(id: string, patch: Partial<Pick<WorkflowNode, 'name' | 'settings' | 'disabled'>>): boolean;
  /** Deletes steps and their connections, as Delete does: `onBeforeDelete` can keep them. */
  removeStep(id: string | string[]): void;
  /**
   * A connection a sign-in that left the page made: the step's
   * connection setting (`field`, or its first) takes it, as one undo step,
   * and the connection lists load again. With `connection: null` the sign-in
   * was given up: only the waiting ends. After a full-page redirect, call it
   * once the editor has loaded the saved draft. False when there's no such
   * step or setting, or the editor is read-only.
   */
  connectionReady(result: { stepId: string; field?: string; connection: Connection | null }): boolean;
}
