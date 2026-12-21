/**
 * The host's model. The editor never calls a model provider
 * itself: it asks the host's `model` callback, which decides which model,
 * account and limits to use. Whatever comes back is untrusted text: it is
 * parsed as data, shown as plain text, and a suggested workflow goes through
 * `migrate()`, `validate()` and the person's review before anything changes.
 */

/** One request to the host's model. */
export interface ModelRequest {
  /** What it's for: `copilot` drafts or edits a workflow; `explain` explains a failed run. */
  purpose: 'copilot' | 'explain';
  /** The instructions. */
  system: string;
  /** The conversation so far; the last is the person's request. */
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  /** The answer must be one JSON object. */
  format: 'json';
  /** Aborted when the person cancels or closes the panel. */
  signal?: AbortSignal;
}

/** The model's answer: its text (a JSON object, as asked), and the tokens it used if the host knows. */
export interface ModelResponse {
  text: string;
  tokens?: number;
}

/** The host's model, as a callback. */
export type ModelAdapter = (request: ModelRequest) => Promise<ModelResponse>;
