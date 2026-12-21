/**
 * Observability adapters: OpenTelemetry tracing and JSON logs for
 * the runtime's `tracer` and `logger` options. Neither imports a vendor
 * SDK: `otelTracer` takes the `@opentelemetry/api` module you already use,
 * and `jsonLogger` writes lines your log shipper reads.
 */
import type { Span, Tracer } from '../runtime/engine';
import type { Logger } from '../runtime/types';

/** The parts of `@opentelemetry/api` the tracer uses, by shape. */
export interface OtelApi {
  trace: {
    getTracer(name: string, version?: string): OtelTracer;
    setSpan(context: unknown, span: OtelSpan): unknown;
  };
  context: { active(): unknown };
}
interface OtelTracer {
  startSpan(name: string, options?: { attributes?: Record<string, string | number | boolean>; startTime?: number }, context?: unknown): OtelSpan;
}
interface OtelSpan {
  setAttribute(key: string, value: string | number | boolean): unknown;
  recordException(error: Error): void;
  setStatus(status: { code: number; message?: string }): unknown;
  end(): void;
}

/** OpenTelemetry's status code for an error. */
const ERROR = 2;

/**
 * The runtime's `tracer` on OpenTelemetry: `kw.job` spans with their
 * step's `kw.step` span inside, and a `kw.run` span for each run, from its
 * start to its end. Attributes carry IDs, never payloads.
 *
 *   import * as api from '@opentelemetry/api';
 *   createRuntime({ …, tracer: otelTracer(api) });
 */
export function otelTracer(api: OtelApi, o: { name?: string; version?: string } = {}): Tracer {
  const tracer = api.trace.getTracer(o.name ?? '@kraftwizard/workflow-core', o.version);
  const raw = new WeakMap<Span, OtelSpan>();
  return {
    startSpan(name, attributes, options = {}) {
      const parent = options.parent ? raw.get(options.parent) : undefined;
      const span = tracer.startSpan(name, { attributes, ...(options.startTime !== undefined && !Number.isNaN(options.startTime) ? { startTime: options.startTime } : {}) }, parent ? api.trace.setSpan(api.context.active(), parent) : undefined);
      const ours: Span = {
        setAttribute: (key, value) => void span.setAttribute(key, value),
        recordError: (error) => {
          const e = error instanceof Error ? error : new Error(String(error));
          span.recordException(e);
          span.setStatus({ code: ERROR, message: e.message });
        },
        end: () => span.end(),
      };
      raw.set(ours, span);
      return ours;
    },
  };
}

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;

/**
 * A logger that writes one JSON object per line: `time`, `level`,
 * `msg`, then the fields — a step's lines carry `tenantId`, `runId`,
 * `workflowId` and `stepId`, and the runtime's own carry the IDs it has.
 * `fields` go on every line (a service name, a region). Lines below `level`
 * are dropped. Writes to `console.log` unless given `write`.
 */
export function jsonLogger(o: { write?: (line: string) => void; level?: keyof typeof LEVELS; fields?: Record<string, unknown>; now?: () => number } = {}): Logger {
  const write = o.write ?? ((line: string) => console.log(line));
  const min = LEVELS[o.level ?? 'info'];
  const line = (level: keyof typeof LEVELS) => (message: string, fields?: Record<string, unknown>) => {
    if (LEVELS[level] < min) return;
    let text: string;
    try {
      text = JSON.stringify({ time: new Date(o.now?.() ?? Date.now()).toISOString(), level, msg: message, ...o.fields, ...fields });
    } catch {
      // A field that isn't JSON (a cycle, a BigInt) mustn't lose the line.
      text = JSON.stringify({ time: new Date(o.now?.() ?? Date.now()).toISOString(), level, msg: message, ...o.fields, fields: String(fields) });
    }
    write(text);
  };
  return { debug: line('debug'), info: line('info'), warn: line('warn'), error: line('error') };
}
