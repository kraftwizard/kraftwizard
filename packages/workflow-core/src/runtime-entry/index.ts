/**
 * @kraftwizard/workflow-core/runtime — the runtime alone: `createRuntime`
 * and the in-memory adapters. The main entry exports all of it too; this
 * entry lets an editor load the engine only when someone runs a test, so a
 * page that only edits workflows never downloads it.
 *
 *   const { createRuntime, MemoryStorage, MemoryQueue } = await import('@kraftwizard/workflow-core/runtime');
 *
 * Import a class (an error, an adapter) from one entry only: in CommonJS
 * each entry carries its own copy, and `instanceof` across them fails.
 */
export { createRuntime } from '../runtime/engine';
export type { Runtime, RuntimeOptions, StartOptions, StartInfo, StartSource, EventListener, ApprovalDelivery, Tracer, Span, Metrics } from '../runtime/engine';
export { MemoryStorage, MemoryQueue, systemClock } from '../runtime/memory';
export type { Clock } from '../runtime/memory';
export { DEFAULT_LIMITS } from '../runtime/limits';
export type { Limits } from '../runtime/limits';
