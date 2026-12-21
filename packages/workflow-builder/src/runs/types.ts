/**
 * The public props and handles of `<RunInspector>` and `<RunList>`. They
 * follow the prototype kit's `mountInspector` and `mountRunList` options.
 * The host owns runs: these components never fetch, retry or decide on
 * their own; they call the host's callbacks.
 */
import type { ModelAdapter } from '../ai/types';
import type { RunEvent, RunExport, RunRecord, RunStatus, StepRegistry, WorkflowDefinition } from '@kraftwizard/workflow-core';
import type { Locale, Messages } from '../i18n';
import type { HostContext } from '../builder/types';

/** What a run action callback may return: the updated record (shown at once), or nothing. */
export type RunActionResult = RunRecord | void | null | undefined | Promise<RunRecord | void | null | undefined>;

/** What the person using the run inspector may do. Each defaults to `true`. */
export interface RunInspectorPermissions {
  /** Retry, cancel, pause, resume and decide runs. Each action also needs its callback. */
  actOnRuns: boolean;
  /** Offer "Test with this input" (with `onUseInput`). */
  test: boolean;
  /** See runs at all. Without it the inspector says so, and never calls `subscribe` or `loadOutput`. */
  viewRuns?: boolean;
}

/**
 * The props of `<RunInspector>`: the run and its definition, its events, and
 * the host's callbacks for live updates and run actions.
 */
export interface RunInspectorProps {
  /** The run to show. */
  run: RunRecord | null;
  /** The definition of the version the run started on. */
  definition?: WorkflowDefinition;
  /** The run's events (`runtime.events(...)`), for the Timeline. Without them it is rebuilt from the record. */
  events?: RunEvent[];
  /** The step to select, e.g. from a deep link. */
  stepId?: string | null;
  height?: number | string;
  theme?: 'inherit' | 'light' | 'dark';
  accent?: string | null;
  className?: string;
  /** Commercial licence key (Workflow or Suite). Without one the inspector shows an evaluation badge off localhost. */
  licenseKey?: string;
  locale?: Locale;
  messages?: Messages;
  /** Text direction. Defaults to right to left for Arabic and Hebrew, left to right otherwise. */
  dir?: 'ltr' | 'rtl';
  /** Data paths masked in input and output, e.g. `form.phone`. */
  sensitive?: string[];
  /** Step manifests, built-in and the host's own. Defaults to the built-ins. */
  registry?: StepRegistry;
  permissions?: Partial<RunInspectorPermissions>;
  /**
   * The host's model, to explain a failed run. It's sent the run's
   * shape, the failed step's settings with typed values replaced and the
   * error with addresses and numbers masked — never the run's data.
   */
  model?: ModelAdapter;
  /** What the mouse wheel does on the canvas. */
  wheel?: 'page' | 'pan';
  /** The tenant and user the host set, passed on to `subscribe` and `loadOutput`. */
  context?: HostContext;

  /**
   * Live updates: call `onRecord` with each new version of the run (and its definition, if it changed). Return an unsubscribe function.
   * `context` is the `context` prop, or undefined. A new tenant or user subscribes again.
   */
  subscribe?: (runId: string, onRecord: (record: RunRecord, definition?: WorkflowDefinition) => void, context?: HostContext) => (() => void) | void;
  /**
   * Loads a step output the runtime stored by reference (`StepRecord.outputRef`) when the person asks for it,
   * e.g. `JSON.parse(await storage.getBlob(tenantId, ref))`. The runtime redacted its secrets before storing it; the
   * `sensitive` paths are masked as in a stored output. Without it the Step tab says the output is stored separately.
   */
  loadOutput?: (request: { runId: string; stepId: string; ref: string; context?: HostContext }) => Promise<unknown>;
  onRetry?: (record: RunRecord) => RunActionResult;
  /** Continue a failed run past its failed step with an output the operator entered: `runtime.skip(tenantId, runId, { output, port, by })`. */
  onSkip?: (record: RunRecord, skip: { output: unknown; port: string }) => RunActionResult;
  /**
   * Runs a failed run again on the workflow's current version:
   * call `runtime.rerun(tenantId, run.id, { by })`, and open the new run.
   */
  onRerun?: (record: RunRecord) => RunActionResult;
  onCancel?: (record: RunRecord) => RunActionResult;
  onPause?: (record: RunRecord) => RunActionResult;
  onResume?: (record: RunRecord) => RunActionResult;
  /** Shown while the run waits for an approval. */
  /** `values` are the answers to the approval's decision form, when it has one. */
  /**
   * `nodeId` is the approval step, passed when parallel branches wait for
   * several approvals at once; pass it on to `runtime.decide`.
   */
  onDecide?: (record: RunRecord, decision: 'approved' | 'rejected', values?: Record<string, unknown>, nodeId?: string) => RunActionResult;
  /** "Test with this input": the run's trigger input, for the editor's test runs. */
  onUseInput?: (input: unknown, record: RunRecord) => void;
  /** A step selected on the canvas or in the timeline (null when cleared), for deep links. */
  onSelect?: (stepId: string | null) => void;
  /** Opens another run: the run this one replays, or the run whose error path started it. Without it the IDs show as text. */
  onOpenRun?: (runId: string) => void;
  /** Host callbacks that threw or rejected. Without it they go to the console. */
  onError?: (error: { area: string; error: unknown }) => void;
}

/** The imperative handle of `<RunInspector>`, through its `ref`. */
export interface RunInspectorHandle {
  select(stepId: string | null): void;
  /** Shows another record (and its definition, when it is another version). */
  setRun(record: RunRecord | null, definition?: WorkflowDefinition): void;
  fit(): void;
  /** The run as one redacted JSON file, as the Export button downloads it; null with no run. */
  exportRun(): RunExport | null;
}

/** The status filter of the run list: every run, or one status. */
export type RunListStatusFilter = 'all' | RunStatus;

/** The run list's filters: status, mode, version, trigger type and time range. */
export interface RunListFilters {
  status: RunListStatusFilter;
  mode: 'all' | 'production' | 'test';
  version: 'all' | number;
  /** A trigger step type, e.g. `trigger.form`. */
  trigger: 'all' | string;
  range: 'day' | 'week' | 'month' | 'ever';
}

/** What the run list asks the host's `load` for: one page of runs matching the filters. */
export interface RunListLoadRequest extends RunListFilters {
  /** The `next` cursor of the previous page, or null for the first page. */
  cursor: string | null;
  /** The tenant and user the host set (the `context` prop), or undefined. */
  context?: HostContext;
}

/** One page of runs from the host's `load`, with the cursor of the next page, if any. */
export interface RunListPage {
  runs: RunRecord[];
  next?: string | null;
  /**
   * The IDs of this page's paused runs that your pause switch holds — the
   * runtime's `paused` option — rather than someone paused by hand
   *. They show as Held. Runs from this runtime say so themselves
   * (`run.held`); this is for runs from a runtime before it, whose last
   * `run.paused` event has `data.by === 'switch'`.
   */
  held?: string[];
}

/**
 * The props of `<RunList>`: the host's `load` and `subscribe`, the starting
 * filters, and what to do when a run is opened.
 */
export interface RunListProps {
  load: (request: RunListLoadRequest) => Promise<RunListPage> | RunListPage;
  /** New and changed runs. Return an unsubscribe function. `context` is the `context` prop, or undefined. */
  subscribe?: (onRecord: (record: RunRecord) => void, context?: HostContext) => (() => void) | void;
  /** The tenant and user the host set, passed on to `load` and `subscribe`. A new tenant or user loads the list again. */
  context?: HostContext;
  /** What the person may do. Without `viewRuns` (default true) the list says so, and never calls `load` or `subscribe`. */
  permissions?: { viewRuns?: boolean };
  onOpen?: (record: RunRecord) => void;
  selectedId?: string | null;
  /** The filters to start with. */
  filters?: Partial<RunListFilters>;
  /** Versions offered in the version filter. Defaults to the versions of the runs loaded. */
  versions?: number[];
  height?: number | string;
  theme?: 'inherit' | 'light' | 'dark';
  accent?: string | null;
  className?: string;
  locale?: Locale;
  messages?: Messages;
  /** Text direction. Defaults to right to left for Arabic and Hebrew, left to right otherwise. */
  dir?: 'ltr' | 'rtl';
  registry?: StepRegistry;
  onError?: (error: { area: string; error: unknown }) => void;
}

/** The imperative handle of `<RunList>`, through its `ref`. */
export interface RunListHandle {
  /** Loads the first page again with the current filters. */
  reload(): void;
  select(id: string | null): void;
}
