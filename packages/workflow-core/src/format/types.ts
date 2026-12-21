/**
 * The workflow definition format. `spec/format.md` is the prose
 * version of these types; `schema.json` is the JSON Schema for them.
 */

import type { FlowControl } from './flow';
import type { TestCase } from './test-cases';

/** The format version this package writes and understands. */
export const SCHEMA_VERSION = 1;

/** A workflow, as a host stores it. */
export interface WorkflowDefinition {
  /** The JSON Schema an editor checks the file against. Ignored at runtime. */
  $schema?: string;
  /** Stable workflow ID, unique within the host's tenant, e.g. `wf_lead_route`. */
  id: string;
  /** The format version. {@link migrate} brings older ones up to {@link SCHEMA_VERSION}. */
  schemaVersion: number;
  /**
   * The host's version number for this definition. Published versions never
   * change; every run records the version it started on.
   */
  version?: number;
  name: string;
  description?: string;
  settings?: WorkflowSettings;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  /**
   * The features added after v1 that this definition uses, e.g.
   * `["errorOutputs"]`. A runtime that doesn't know one refuses the
   * definition. {@link migrate} keeps it up to date; see `FEATURES`.
   */
  requires?: string[];
  /** Sticky notes and groups on the canvas. The editor's; the runtime ignores them. */
  layout?: CanvasLayout;
  /** Saved test cases: run before publishing; the runtime runs them only when asked. */
  tests?: TestCase[];
  /** Host metadata. Kept as-is through every load and save. */
  meta?: Record<string, unknown>;
}

/** The colours a sticky note or a group can take. */
export type CanvasColor = 'yellow' | 'blue' | 'green' | 'pink' | 'gray';

/** Free text on the canvas. Plain text: never HTML. */
export interface CanvasNote {
  id: string;
  text: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  color?: CanvasColor;
}

/** A labelled frame around some steps; it follows them as they move. */
export interface CanvasGroup {
  id: string;
  label: string;
  /** The steps it frames, by ID. */
  nodes: string[];
  color?: CanvasColor;
}

/** The canvas's own additions to a definition. */
export interface CanvasLayout {
  notes?: CanvasNote[];
  groups?: CanvasGroup[];
}

/** Workflow-wide settings: time zone, default retries, run limits and the error path. */
export interface WorkflowSettings {
  /** IANA time zone for schedules and dates, e.g. `Europe/London`. */
  timezone?: string;
  /** Default retries for steps that don't set their own. */
  retries?: number;
  /** Limits for one run, overriding the runtime's. */
  limits?: {
    /** Active time in seconds, waits excluded. */
    activeSeconds?: number;
    /** Total duration in seconds, waits included. */
    totalSeconds?: number;
  };
  /** What runs when a run fails. */
  errorPath?: ErrorPath;
  /**
   * The working hours that delays and timeouts in working time count in
   *: a calendar, or the name of one the host keeps.
   */
  calendar?: BusinessCalendar | string;
  /** Priority, throttle, debounce, batching and step limits. */
  flow?: FlowControl;
  /** Values of the host's own workflow settings fields. */
  host?: Record<string, unknown>;
}

/** Working days and hours, and days off, for delays and timeouts in working time. */
export interface BusinessCalendar {
  /** IANA time zone. Defaults to the workflow's. */
  timezone?: string;
  /** Working days, 1 (Monday) to 7 (Sunday). Defaults to Monday to Friday. */
  days?: number[];
  /** Each working day's hours, as `HH:MM`. Defaults to 09:00 to 17:00. */
  hours?: { start: string; end: string };
  /** Days off, as `YYYY-MM-DD` in the calendar's time zone. */
  holidays?: string[];
}

/** Another workflow, started with the failed run's details as its input. */
export interface ErrorPath {
  workflowId: string;
}

/** One step. Its `id` is stable and names its output: `{{enrich.body}}`. */
export interface WorkflowNode {
  /** Readable, unique within the workflow, never reused for another step. */
  id: string;
  /** A registered step type, e.g. `http.request`. */
  type: string;
  /** Display name. */
  name?: string;
  /** The step manifest's version these settings were written for. Missing means 1. */
  typeVersion?: number;
  /** The step's settings: literal values or `{{ }}` templates. */
  settings: Record<string, unknown>;
  /** How the step behaves on failure. */
  options?: NodeOptions;
  /** Runs pass straight through a disabled step. */
  disabled?: boolean;
  /** Canvas position, top-left, in canvas units. Ignored by the runtime. */
  x?: number;
  y?: number;
  /** Host metadata for this step. */
  meta?: Record<string, unknown>;
}

/** A step's failure handling: retries, backoff, timeout and whether the run stops or continues. */
export interface NodeOptions {
  /** Retries after the first attempt. */
  retries?: number;
  backoff?: 'exponential' | 'fixed';
  /** Seconds before an attempt times out. */
  timeout?: number;
  /** Stop the run (default) or continue with a warning. */
  onError?: 'stop' | 'continue';
  notes?: string;
}

/**
 * A connection from one step's output to another step. `port` names the
 * output on steps with more than one: `true`/`false`, `case0`…`default`,
 * `approved`/`rejected`/`expired`, `received`/`timeout`, `each`/`done`.
 */
export interface WorkflowEdge {
  id: string;
  from: string;
  to: string;
  /** Omitted for a step's single `out` output. */
  port?: string;
}

/* ------------------------------------------------------------------------ */

/** How serious a validation issue is. Errors stop a run; warnings don't. */
export type IssueLevel = 'error' | 'warning';

/** Every code {@link validate} reports, so hosts can translate them. */
export type IssueCode =
  | 'format.shape'
  | 'format.version'
  | 'trigger.none'
  | 'trigger.many'
  | 'step.unknown'
  | 'step.version'
  | 'step.notAllowed'
  | 'id.invalid'
  | 'id.duplicate'
  | 'id.reserved'
  | 'id.shadowsFunction'
  | 'edge.duplicate'
  | 'edge.dangling'
  | 'edge.port'
  | 'edge.toTrigger'
  | 'edge.self'
  /** A connection out of a step with no outputs, such as End, which finishes the run. */
  | 'edge.fromEnd'
  /** Reported by runtimes from before parallel branches; no longer reported. */
  | 'edge.fanout'
  | 'parallel.loop'
  | 'parallel.join'
  | 'graph.cycle'
  | 'graph.unreachable'
  | 'feature.unsupported'
  | 'approval.form'
  /** A manual start's input form that can't be used. */
  | 'trigger.form'
  | 'approval.rule'
  | 'calendar.invalid'
  | 'respond.step'
  | 'flow.invalid'
  | 'layout.invalid'
  | 'tests.invalid'
  | 'field.required'
  | 'field.type'
  | 'field.option'
  | 'field.cron'
  | 'field.range'
  | 'template.unclosed'
  | 'template.empty'
  | 'template.syntax'
  | 'template.function'
  | 'template.pipe'
  /** A secret used other than whole, as text. */
  | 'secret.use'
  | 'ref.unknown'
  | 'ref.order'
  | 'ref.loop'
  | 'branch.none'
  | 'branch.open'
  | 'loop.body'
  | 'loop.nested';

/** One problem {@link validate} found, with a stable code and where it is in the definition. */
export interface ValidationIssue {
  code: IssueCode;
  level: IssueLevel;
  message: string;
  /** The step the issue is on, if any. */
  nodeId?: string;
  /** The edge the issue is on, if any. */
  edgeId?: string;
  /** The setting the issue is on, if any. */
  field?: string;
  /** JSON Pointer to the offending value, e.g. `/nodes/2/settings/url`. */
  path?: string;
}

/** What {@link validate} returns: every issue, and `ok` when none of them is an error. */
export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
}
