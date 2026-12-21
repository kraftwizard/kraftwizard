/**
 * Compare two runs: where their paths split, the steps only one
 * ran, and the outputs that differ — down to each value, by path.
 */
import { valueChanges, type ValueChange } from '../format/diff';
import type { RunRecord } from '../runtime/types';

/** Everything that differs between two runs. */
export interface RunComparison {
  /** The trigger inputs. */
  input: ValueChange[];
  /** Steps both ran that left by different outputs: where the paths split. */
  splits: Array<{ nodeId: string; a?: string; b?: string }>;
  /** Steps only the first, or only the second, ran. */
  onlyA: string[];
  onlyB: string[];
  /** Steps both ran with different outputs. */
  outputs: Array<{ nodeId: string; changes: ValueChange[] }>;
  /** Steps whose status differs, such as succeeded in one and failed in the other. */
  statuses: Array<{ nodeId: string; a?: string; b?: string }>;
  same: boolean;
}

const ran = (r: RunRecord, id: string) => ['succeeded', 'failed', 'waiting', 'running'].includes(r.steps[id]?.status ?? '');

/** What differs between run `a` and run `b`, step by step in `order` (the definition's, when given). */
export function compareRuns(a: RunRecord, b: RunRecord, order?: readonly string[]): RunComparison {
  const ids = [...new Set([...(order ?? []), ...Object.keys(a.steps), ...Object.keys(b.steps)])];
  const out: RunComparison = { input: valueChanges(a.input, b.input), splits: [], onlyA: [], onlyB: [], outputs: [], statuses: [], same: true };
  for (const id of ids) {
    const x = a.steps[id];
    const y = b.steps[id];
    const inA = ran(a, id);
    const inB = ran(b, id);
    if (inA && !inB) out.onlyA.push(id);
    else if (inB && !inA) out.onlyB.push(id);
    if (inA && inB && (x?.port ?? 'out') !== (y?.port ?? 'out')) out.splits.push({ nodeId: id, a: x?.port, b: y?.port });
    if ((x?.status ?? undefined) !== (y?.status ?? undefined) && x && y) out.statuses.push({ nodeId: id, a: x.status, b: y.status });
    if (inA && inB) {
      const changes = valueChanges(x?.output, y?.output);
      if (changes.length) out.outputs.push({ nodeId: id, changes });
    }
  }
  out.same = !out.input.length && !out.splits.length && !out.onlyA.length && !out.onlyB.length && !out.outputs.length && !out.statuses.length;
  return out;
}
