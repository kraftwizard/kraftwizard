/**
 * Steps pasted from the system clipboard, loaded on the first such
 * paste. They were copied in another tab or another copy of the editor, so
 * they are untrusted: checked as an imported workflow is — parsed, migrated
 * to this version's format, and rid of steps this account may not use —
 * before `graph.paste` gives them fresh IDs.
 */
import type { StepRegistry, WorkflowDefinition } from '@kraftwizard/workflow-core';
import type { Clipboard } from '../editor/operations';
import { addMessages } from '../i18n';
import { dialogsMessages } from './overlays/HostOverlays.messages';
import { prepareImport } from '../editor/prepareImport';

// `import.bad`, for a payload that fails the checks.
addMessages(dialogsMessages);

/** The steps and connections in a clipboard payload, and the labels of the step types left out. Throws as an import does. */
export function readSteps(text: string, o: { registry: StepRegistry; allowed: Set<string> | null; current: WorkflowDefinition }): { clip: Clipboard; refused: string[] } {
  const r = prepareImport(text, o);
  return { clip: { nodes: r.definition.nodes, edges: r.definition.edges }, refused: r.refused };
}
