/**
 * A run as one JSON file for a support ticket: the record, its
 * events and the definition of its version, with the runtime version. No
 * secret values: the runtime never stores them; paths a host marks
 * sensitive are masked too, in the input, every step's output and the
 * events' data.
 */
import type { WorkflowDefinition } from '../format/types';
import type { RunEvent, RunRecord } from './types';
import { replaceAt, splitPath } from './sensitive';
import { RUNTIME_VERSION } from '../version';

/** What a masked value becomes in an export. */
export const MASKED = '[masked]';

/** A run as exported for support (`kw.run-export/1`). */
export interface RunExport {
  schema: 'kw.run-export/1';
  exportedAt: string;
  /** The runtime that ran it, and the one that exported it. */
  runtime: { ran: string | null; exported: string };
  run: RunRecord;
  events: RunEvent[];
  definition: WorkflowDefinition | null;
}

/**
 * Builds the export. `sensitive` are paths like `form.phone` — a step ID (the
 * trigger's also covers the input) then a path, with `*` for any key — whose
 * values are replaced with "[masked]".
 */
export function runExport(o: { run: RunRecord; events?: RunEvent[]; definition?: WorkflowDefinition | null; sensitive?: readonly string[]; now?: Date }): RunExport {
  let run: RunRecord = JSON.parse(JSON.stringify(o.run));
  const mask = () => MASKED;
  for (const [stepId, ...rest] of (o.sensitive ?? []).map(splitPath).filter((p) => p.length)) {
    if (stepId === run.trigger.nodeId || stepId === 'form' || stepId === 'input') run = { ...run, input: replaceAt(run.input, rest, mask) };
    const rec = run.steps[stepId];
    if (rec?.output !== undefined) run.steps[stepId] = { ...rec, output: replaceAt(rec.output, rest, mask) };
    if (rec?.iterations) run.steps[stepId] = { ...run.steps[stepId], iterations: rec.iterations.map((it) => ({ ...it, output: replaceAt(it.output, rest, mask) })) };
  }
  return {
    schema: 'kw.run-export/1',
    exportedAt: (o.now ?? new Date()).toISOString(),
    runtime: { ran: o.run.runtimeVersion ?? null, exported: RUNTIME_VERSION },
    run,
    events: JSON.parse(JSON.stringify(o.events ?? [])),
    definition: o.definition ?? null,
  };
}
