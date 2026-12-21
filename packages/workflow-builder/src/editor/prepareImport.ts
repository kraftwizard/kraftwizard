/**
 * Pasted or generated JSON as a definition to load, with no React: the import
 * dialog, a paste from another tab and the copilot all go through it, and so
 * can a server reading a model's answer.
 *
 * @module
 */
import { migrate, validate, type ValidationIssue, type StepRegistry, type WorkflowDefinition } from '@kraftwizard/workflow-core';

/** A definition ready to load, with what preparing it changed, left out or found wrong. */
export interface Prepared {
  definition: WorkflowDefinition;
  /** What migrating changed, in words. */
  changes: string[];
  /** Labels of the step types removed because this account may not use them. */
  refused: string[];
  /**
   * What makes it invalid as it was given, such as a connection to
   * a step it doesn't have, which loading would drop: errors, leaving out
   * those of the steps removed.
   */
  issues: ValidationIssue[];
}

/**
 * Turns pasted JSON into a definition to load: migrated to the current
 * format, without steps this account may not use (and their connections),
 * keeping the current workflow's ID, version and host metadata.
 * Throws with a message for the person when it can't.
 */
export function prepareImport(json: string, o: { registry: StepRegistry; allowed: Set<string> | null; current: WorkflowDefinition }): Prepared {
  const parsed: unknown = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray((parsed as { nodes?: unknown }).nodes)) {
    throw new Error('Expected a workflow: an object with "nodes" and "edges"');
  }
  const { definition, changes } = migrate(parsed, o.registry);
  const refused = new Set<string>();
  const gone = new Set<string>();
  // Unknown types stay, flagged by the checks; known ones this account can't use go.
  const nodes = definition.nodes.filter((n) => {
    const m = o.registry.get(n.type);
    if (!o.allowed || !m || o.allowed.has(n.type)) return true;
    refused.add(m.label);
    gone.add(n.id);
    return false;
  });
  const ids = new Set(nodes.map((n) => n.id));
  const issues = validate(definition, { registry: o.registry }).issues.filter((i) => i.level === 'error' && !(i.nodeId && gone.has(i.nodeId)));
  const { id, version, meta } = o.current;
  return {
    definition: {
      ...definition,
      id,
      ...(version !== undefined ? { version } : {}),
      ...(meta !== undefined ? { meta } : {}),
      nodes,
      edges: definition.edges.filter((e) => ids.has(e.from) && ids.has(e.to)),
    },
    changes,
    refused: [...refused],
    issues,
  };
}
