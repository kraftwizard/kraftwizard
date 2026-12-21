/**
 * Step manifests: the serialisable half of a step, shared by the
 * editor and the runtime. The server-only half is a handler registered
 * with the runtime; the editor never imports one.
 */

/** A JSON Schema, as plain data. */
export type JsonSchema = {
  type?: string | string[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: unknown[];
  additionalProperties?: boolean | JsonSchema;
  format?: string;
  [key: string]: unknown;
};

/** The palette group a step is listed under. */
export type StepGroup = 'Triggers' | 'Logic' | 'Actions' | 'AI' | 'Utilities';

/** What a connection is for: a built-in kind, or a host's own (e.g. `orbit`). The host resolves the actual credentials. */
// The union keeps editor hints for the built-in kinds while any string is allowed.
// eslint-disable-next-line @typescript-eslint/ban-types
export type ConnectionType = 'slack' | 'http' | 'ai' | 'partner' | 'mcp' | (string & {});

/**
 * A setting, as a field of the MIT form renderer draws it: the
 * `@kraftwizard/forms-core` field definition, plus three workflow keys.
 */
export interface SettingsField {
  id: string;
  /** The key in the node's `settings`. */
  name: string;
  /**
   * A form field type (`text`, `textarea`, `number`, `select`, `switch`), or
   * one the editor registers: `conditions`, `cases` (Switch's condition
   * cases), `cron`, `connection`, `code`.
   */
  type: string;
  props: {
    label: string;
    required?: boolean;
    placeholder?: string;
    helperText?: string;
    options?: Array<{ label: string; value: string } | string>;
    min?: number;
    max?: number;
    rows?: number;
    columnSpan?: number;
  };
  defaultValue?: unknown;
  /** Whether the value may contain `{{ }}` templates. Text fields default to yes. */
  template?: boolean;
  /** A host data source for the options, e.g. `slack.channels`. */
  source?: string;
  /** For `type: 'connection'`: the kind of connection. */
  connection?: ConnectionType;
}

/** How a step waits. */
export type WaitKind = 'delay' | 'event' | 'approval' | 'callback' | 'workflow';

/** One output of a step: the `port` an edge leaves from, and its label on the canvas. */
export interface StepPort {
  id: string;
  label: string;
}

/** A step type's serialisable description: its label, group, icon, ports and settings fields. */
export interface StepManifest {
  /** `group.name`, e.g. `http.request`. Built-ins never start with a host prefix. */
  type: string;
  /** Manifest version; settings written for an older one migrate on load. */
  version: number;
  label: string;
  group: StepGroup;
  icon: string;
  description: string;
  /** A trigger starts a run; a workflow has exactly one. */
  trigger?: boolean;
  /**
   * Outputs. A function when they depend on settings (Switch's cases).
   * An empty list ends the run (End).
   */
  ports: StepPort[] | ((settings: Record<string, unknown>) => StepPort[]);
  settings: SettingsField[];
  /** The step's output, as `{{<stepId>.<path>}}` reads it. */
  output: JsonSchema;
  /**
   * The output for these settings, when they shape it, as
   * Transform data's keys do. `outputOf(registry, type, settings)` uses it,
   * and falls back to `output`.
   */
  outputFor?: (settings: Record<string, unknown>) => JsonSchema;
  /**
   * For a trigger: the app event it starts on. `runtime.emit()` of
   * that event starts every active workflow with this trigger, its payload
   * as the trigger's output.
   */
  event?: string;
  /** Calls something outside the runtime; dry runs return sample output. */
  external?: boolean;
  wait?: WaitKind;
  /** Runs through the connector partner adapter. */
  partner?: boolean;
  /** Help link shown in the editor. */
  docsUrl?: string;
  /** Upgrades settings written for an older manifest version. */
  migrate?: (settings: Record<string, unknown>, fromVersion: number) => Record<string, unknown>;
}

/**
 * An app event the host emits: its type, such as
 * `deal.stageChanged`, and its payload's schema, which `emit()` checks and
 * the editor reads to type `{{<trigger>.payload.…}}`.
 */
export interface AppEventType {
  type: string;
  label: string;
  description?: string;
  payload: JsonSchema;
}

/** The ports of a step, given its settings. */
export function portsOf(manifest: StepManifest, settings: Record<string, unknown> = {}): StepPort[] {
  return typeof manifest.ports === 'function' ? manifest.ports(settings) : manifest.ports;
}
