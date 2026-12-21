/**
 * Runtime limits (section 10.9's starting defaults, Q10).
 * Each can be changed per runtime and per tenant; each breach has a typed
 * error code and an event.
 */
export interface Limits {
  /** Trigger payload, in bytes of JSON. `limit.payload` */
  payloadBytes: number;
  /** A step output larger than this is stored by reference. */
  inlineOutputBytes: number;
  /** The largest output stored by reference. `limit.output` */
  outputBytes: number;
  /** Steps executed per run, loop iterations included unless `countLoopIterations` is off. `limit.steps` */
  stepsPerRun: number;
  /**
   * Whether every pass of a loop body counts toward `stepsPerRun` — the
   * default. Off, only a loop's first pass does, and later passes count
   * toward `loopStepsPerRun` instead, so a 1,000-item For each fits in a run
   * (open founder question on the For each cap and the step limit).
   */
  countLoopIterations: boolean;
  /** Steps run in a loop's later passes when `countLoopIterations` is off. `limit.loopSteps` */
  loopStepsPerRun: number;
  /** Items per For each, and passes per Repeat. `limit.loopItems`, `limit.loopPasses` */
  loopItems: number;
  /** Active run time, waits excluded. `limit.activeTime` → timed_out */
  activeSeconds: number;
  /** Total run duration, waits included. `limit.totalTime` → timed_out */
  totalSeconds: number;
  /** The longest single delay, wait or approval. `limit.wait` */
  waitSeconds: number;
  /** HTTP step timeout default and maximum. */
  httpTimeoutSeconds: number;
  httpMaxTimeoutSeconds: number;
  /** Largest HTTP response body read. `limit.response` */
  httpResponseBytes: number;
  /** Webhook signature timestamp tolerance. */
  webhookToleranceSeconds: number;
  /** Default retries for a step. */
  retries: number;
  /** Default step timeout. */
  stepTimeoutSeconds: number;
  /** How deep Run workflow steps may call workflows that call workflows. `limit.depth` */
  subworkflowDepth: number;
  /**
   * A run's saved record and state, in bytes of JSON, outputs stored by
   * reference not counted. A step that takes it over fails with
   * `limit.state`, and its output isn't kept.
   */
  stateBytes: number;
  /** A definition, in bytes of JSON, that can be started or activated. `limit.definition` */
  definitionBytes: number;
  /** The time one step's templates may take to render, all together, in ms. `step.template` */
  renderMs: number;
}

/** The limits a runtime uses where the host doesn't set its own. */
export const DEFAULT_LIMITS: Readonly<Limits> = Object.freeze({
  payloadBytes: 1_000_000,
  inlineOutputBytes: 256 * 1024,
  // Above httpResponseBytes, so a response at its limit still fits in the step's output with its status and headers.
  outputBytes: 12 * 1024 * 1024,
  stepsPerRun: 500,
  countLoopIterations: true,
  loopStepsPerRun: 50_000,
  loopItems: 1000,
  activeSeconds: 15 * 60,
  // A day above waitSeconds, so a run can still finish after its longest wait.
  totalSeconds: 31 * 86_400,
  waitSeconds: 30 * 86_400,
  httpTimeoutSeconds: 30,
  httpMaxTimeoutSeconds: 300,
  httpResponseBytes: 10 * 1024 * 1024,
  webhookToleranceSeconds: 300,
  retries: 3,
  stepTimeoutSeconds: 60,
  subworkflowDepth: 5,
  stateBytes: 16 * 1024 * 1024,
  definitionBytes: 2 * 1024 * 1024,
  renderMs: 1000,
});

/** UTF-8 size of a value's JSON. */
export const jsonBytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value ?? null) ?? 'null').length;
