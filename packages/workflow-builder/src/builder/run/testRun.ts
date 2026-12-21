/**
 * Dry test runs in the browser: the workflow-core runtime with in-memory
 * adapters. Logic and mapping run for real; steps that call outside the
 * runtime return sample output, so nothing leaves the browser.
 *
 * "Test this step" runs the step alone: the steps before it are
 * pinned to their pinned, last-run or sample outputs and lined up in front
 * of it, so only Set variable steps (which put `vars` in scope) and the step
 * itself run. A step inside a For each, or after one, runs with what comes
 * before it instead.
 *
 * The runtime comes from its own entry, loaded on the first test run, so a
 * page that only edits workflows never downloads the engine.
 */
import {
  ancestors,
  descendants,
  indexGraph,
  isLoopType,
  loopBody,
  loopOf,
  portsOf,
  topoOrder,
  type Runtime,
  type RunEvent,
  type RunRecord,
  type SampleHandler,
  type StepManifest,
  type StepHandler,
  type StepRegistry,
  type WorkflowDefinition,
  type WorkflowNode,
} from '@kraftwizard/workflow-core';
import { previewData, type FormSchemas } from '../inspector/data';

export interface DryRunOptions {
  definition: WorkflowDefinition;
  input: unknown;
  registry: StepRegistry;
  handlers?: Record<string, StepHandler>;
  samples?: Record<string, SampleHandler>;
  env?: Record<string, unknown>;
  pins?: Record<string, unknown>;
  outcomes?: Record<string, string>;
  /** Run up to and including this step only. */
  only?: string;
  /** Steps to pause before. */
  breakpoints?: string[];
  onEvent?: (event: RunEvent) => void;
  /** Gets the run's runtime, so a run paused at a breakpoint can continue. */
  session?: { runtime?: Runtime };
}

export async function dryRun(o: DryRunOptions): Promise<RunRecord> {
  let definition = o.definition;
  let pins = o.pins;
  if (o.only) {
    const trimmed = trimTo(o.definition, o.registry, o.only);
    if (!trimmed) throw new Error(`“${o.only}” isn’t connected to the trigger`);
    // Only the step runs (TST-02), unless it is inside or after a loop.
    const alone = isolateStep({ definition: o.definition, registry: o.registry, id: o.only, pins: o.pins ?? {}, input: o.input, env: o.env });
    definition = alone?.definition ?? trimmed;
    pins = alone?.pins ?? o.pins;
  }
  const { createRuntime, MemoryQueue, MemoryStorage } = await import('@kraftwizard/workflow-core/runtime');
  const runtime = createRuntime({
    storage: new MemoryStorage(),
    queue: new MemoryQueue(),
    registry: o.registry,
    handlers: o.handlers,
    samples: o.samples,
    env: o.env,
  });
  if (o.session) o.session.runtime = runtime;
  return runtime.test(definition, o.input, {
    tenantId: 'builder',
    testMode: 'dry',
    pins,
    outcomes: o.outcomes,
    breakpoints: o.breakpoints,
    onEvent: o.onEvent,
  });
}

/** The steps a finished run ran and skipped, as a saved test case expects them. */
export function expectFrom(record: RunRecord): { status: string; ran: string[]; skipped: string[] } {
  const ids = Object.keys(record.steps);
  return {
    status: record.status,
    ran: ids.filter((id) => ['succeeded', 'failed'].includes(record.steps[id].status)),
    skipped: ids.filter((id) => record.steps[id].status === 'skipped'),
  };
}

/**
 * The definition cut down to `id` and every step that can run before it, so a
 * run stops after `id`. A For each before the step keeps its whole body (it
 * runs before the step too); a For each the step is inside keeps only the
 * part of its body up to the step. Null when the step isn't connected to the
 * trigger, so it can't run at all.
 */
export function trimTo(def: WorkflowDefinition, registry: StepRegistry, id: string): WorkflowDefinition | null {
  const index = indexGraph(def);
  if (!index.byId.has(id)) return null;
  const trigger = def.nodes.find((n) => registry.get(n.type)?.trigger);
  if (!trigger) return null;
  const reach = descendants(def, trigger.id, index);
  reach.add(trigger.id);
  if (!reach.has(id)) return null;
  const keep = new Set([id, ...[...ancestors(def, id, index)].filter((x) => reach.has(x))]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const nid of [...keep]) {
      if (!isLoopType(index.byId.get(nid)?.type)) continue;
      const body = loopBody(def, nid, index);
      if (body.has(id)) continue;
      for (const b of body) {
        if (!keep.has(b) && reach.has(b)) {
          keep.add(b);
          changed = true;
        }
      }
    }
  }
  return {
    ...def,
    nodes: def.nodes.filter((n) => keep.has(n.id)),
    edges: def.edges.filter((e) => keep.has(e.from) && keep.has(e.to)),
  };
}

/**
 * "Test this step": a definition in which only `id` runs. Every step
 * between the trigger (whose output is the test input) and it is pinned to
 * the output the inspector shows for it — the tester's pin, the last run's
 * output or a sample — and the steps are lined up one
 * after another, so each passes straight on to the next along its first
 * output, whichever branch leads to `id`. Set variable steps still run, as
 * they are what puts `{{vars.…}}` in scope. Null when the step isn't
 * connected to the trigger, or is inside or after a For each or Repeat,
 * whose items only a run of the loop gives.
 */
export function isolateStep(o: {
  definition: WorkflowDefinition;
  registry: StepRegistry;
  id: string;
  pins: Record<string, unknown>;
  input: unknown;
  record?: RunRecord | null;
  env?: Record<string, unknown>;
  formSchema?: FormSchemas;
}): { definition: WorkflowDefinition; pins: Record<string, unknown> } | null {
  const trimmed = trimTo(o.definition, o.registry, o.id);
  if (!trimmed) return null;
  const index = indexGraph(trimmed);
  if (loopOf(trimmed, o.id, index) || trimmed.nodes.some((n) => isLoopType(n.type))) return null;
  let order: string[];
  try {
    order = topoOrder(trimmed, index).filter((x) => x !== o.id);
  } catch {
    return null;
  }
  const data = previewData({ definition: o.definition, registry: o.registry, record: o.record ?? null, pins: o.pins, testInput: o.input, env: o.env, formSchema: o.formSchema });
  const pins = { ...o.pins };
  for (const x of order) {
    const type = index.byId.get(x)?.type ?? '';
    // The trigger's output is the run's input, and Set variable steps put {{vars.…}} in scope: neither is pinned.
    if (type !== 'util.set' && !o.registry.get(type)?.trigger && !Object.prototype.hasOwnProperty.call(pins, x)) pins[x] = data.steps[x];
  }
  const chain = [...order, o.id].map((x) => index.byId.get(x)!);
  const edges = chain.slice(1).map((n, i) => {
    const from = chain[i];
    const m = o.registry.get(from.type);
    const port = m ? portsOf(m, from.settings)[0]?.id : undefined;
    return { id: `kwwb-step-${i}`, from: from.id, to: n.id, ...(port && port !== 'out' ? { port } : {}) };
  });
  return { definition: { ...trimmed, nodes: chain, edges }, pins };
}

/** Steps that wait for a person or an event, whose outcome a test run picks. */
export function outcomeSteps(def: WorkflowDefinition, manifestOf: (type: string) => StepManifest | undefined): Array<{ node: WorkflowNode; manifest: StepManifest; ports: ReturnType<typeof portsOf> }> {
  const out: Array<{ node: WorkflowNode; manifest: StepManifest; ports: ReturnType<typeof portsOf> }> = [];
  for (const node of def.nodes) {
    const manifest = manifestOf(node.type);
    if (!manifest?.wait) continue;
    const ports = portsOf(manifest, node.settings);
    if (ports.length > 1) out.push({ node, manifest, ports });
  }
  return out;
}
