/**
 * Errors steps throw. Built-in steps treat timeouts, 429 and 5xx as
 * retryable and other 4xx as fatal; a custom step says which it is by
 * throwing one of these. A template that can't be evaluated is fatal; anything
 * else thrown counts as retryable.
 */

/** An error a step throws to say how it failed and whether retrying can help. */
export class StepError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly retryable: boolean,
    /** Wait at least this long before retrying (`Retry-After`). */
    readonly retryAfterMs?: number,
    /** The setting at fault, when there is one, so the editor can go to it. */
    readonly field?: string
  ) {
    super(message);
    this.name = 'StepError';
  }
}

/** Retrying may help: a timeout, a rate limit, a server error. */
export class RetryableError extends StepError {
  constructor(message: string, options: { code?: string; retryAfterMs?: number; field?: string } = {}) {
    super(message, options.code ?? 'step.retryable', true, options.retryAfterMs, options.field);
    this.name = 'RetryableError';
  }
}

/** Retrying can't help: bad input, a missing record, a refused request. */
export class FatalError extends StepError {
  constructor(message: string, options: { code?: string; field?: string } = {}) {
    super(message, options.code ?? 'step.fatal', false, undefined, options.field);
    this.name = 'FatalError';
  }
}

/** A runtime limit was reached. */
export class LimitError extends StepError {
  constructor(message: string, code: `limit.${string}`) {
    super(message, code, false);
    this.name = 'LimitError';
  }
}

/** `beforeStart` refused a run. */
export class QuotaError extends Error {
  readonly code = 'quota.exceeded';
  constructor(message: string) {
    super(message);
    this.name = 'QuotaError';
  }
}

/** A definition the runtime refuses to start: it has validation errors. */
export class InvalidDefinitionError extends Error {
  readonly code = 'definition.invalid';
  constructor(readonly issues: Array<{ code: string; message: string; nodeId?: string }>) {
    super(`The workflow has ${issues.length} problem${issues.length === 1 ? '' : 's'}: ${issues[0]?.message ?? ''}`);
    this.name = 'InvalidDefinitionError';
  }
}

/** A resume token that is unknown, already used or expired. */
export class TokenError extends Error {
  readonly code: 'token.invalid' | 'token.used' | 'token.expired';
  constructor(code: 'token.invalid' | 'token.used' | 'token.expired', message: string) {
    super(message);
    this.code = code;
    this.name = 'TokenError';
  }
}

/** Too many requests from outside for a tenant; the host answers 429 with Retry-After. */
export class RateLimitError extends Error {
  readonly code = 'rate.limited';
  constructor(readonly retryAfterSeconds: number) {
    super(`Too many requests; try again in ${retryAfterSeconds} s`);
    this.name = 'RateLimitError';
  }
}

/** An output entered by hand doesn't fit the step's output schema. */
export class OutputSchemaError extends Error {
  readonly code = 'output.invalid';
  constructor(readonly issues: string[]) {
    super(`The output doesn’t fit this step: ${issues.slice(0, 3).join('; ')}`);
    this.name = 'OutputSchemaError';
  }
}

/** A decision's answers don't fit the approval's decision form. */
export class DecisionValuesError extends Error {
  readonly code = 'approval.values';
  constructor(readonly issues: Array<{ field: string; message: string }>) {
    super(issues.map((i) => i.message).join('; '));
    this.name = 'DecisionValuesError';
  }
}

/**
 * What a run was started or an event emitted with doesn't fit what it
 * declares: a manual start's input form, or a registered event's
 * payload schema. Nothing starts.
 */
export class InputError extends Error {
  readonly code = 'input.invalid';
  constructor(readonly issues: Array<{ field: string; message: string }>) {
    super(issues.map((i) => i.message).join('; '));
    this.name = 'InputError';
  }
}

/** The run isn't in a state that allows this action. */
export class RunStateError extends Error {
  readonly code = 'run.state';
  constructor(message: string) {
    super(message);
    this.name = 'RunStateError';
  }
}

/**
 * How a thrown value is recorded and whether to retry. Checked by shape, not
 * `instanceof`: the package's entry points each bundle these classes, so an
 * error from `@kraftwizard/workflow-core/steps` isn't an instance of the
 * main entry's `StepError` — and neither is one from a host's own copy.
 */
export function classify(error: unknown): { code: string; message: string; retryable: boolean; retryAfterMs?: number; field?: string } {
  const e = error as Partial<StepError> | null;
  if (e && typeof e === 'object' && typeof e.retryable === 'boolean' && typeof e.code === 'string') {
    return {
      code: e.code,
      message: String(e.message ?? ''),
      retryable: e.retryable,
      ...(typeof e.retryAfterMs === 'number' ? { retryAfterMs: e.retryAfterMs } : {}),
      ...(typeof e.field === 'string' && e.field ? { field: e.field } : {}),
    };
  }
  if (error instanceof Error && error.name === 'AbortError') return { code: 'step.timeout', message: 'The step timed out', retryable: true };
  // A template that can't be evaluated fails the same way every time, so retrying only delays the failure.
  if (error instanceof Error && error.name === 'ExpressionError') return { code: 'expression.invalid', message: error.message, retryable: false };
  const message = error instanceof Error ? error.message : String(error);
  return { code: 'step.error', message, retryable: true };
}
