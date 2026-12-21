/**
 * Where a definition uses app connections: every step setting that
 * holds a connection ID, so the editor and inspector can flag each step that
 * uses a connection needing re-auth.
 */
import type { WorkflowDefinition } from './types';
import { createStepRegistry, type StepRegistry } from '../steps/registry';

/** A step setting that holds a connection ID, and the kind of connection it picks. */
export interface ConnectionUse {
  nodeId: string;
  field: string;
  connectionId: string;
  type?: string;
}

let builtIns: StepRegistry | undefined;

/** Every connection a definition's steps use, step by step, in the order of the steps. */
export function connectionUses(definition: Pick<WorkflowDefinition, 'nodes'>, registry: StepRegistry = (builtIns ??= createStepRegistry())): ConnectionUse[] {
  const out: ConnectionUse[] = [];
  for (const n of Array.isArray(definition?.nodes) ? definition.nodes : []) {
    for (const f of registry.get(n?.type)?.settings ?? []) {
      const id = n.settings?.[f.name];
      if (f.type === 'connection' && typeof id === 'string' && id) out.push({ nodeId: n.id, field: f.name, connectionId: id, ...(f.connection ? { type: f.connection } : {}) });
    }
  }
  return out;
}
