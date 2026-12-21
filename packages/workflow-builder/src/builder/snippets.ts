/**
 * Snippets: a selection saved to reuse, and inserted again later. The
 * host owns them, as it owns every definition: saving hands one to
 * `onSaveSnippet`, and the ones to insert come back in `snippets`. The editor
 * keeps none itself. Loaded with the command palette, never up front.
 */
import * as ops from '../editor/operations';
import { readSteps } from './clipboard';
import type { BuilderContextValue } from './context';
import type { WorkflowSnippet } from './types';

/** Whether the selection can be saved as a snippet: the host takes them, and the workflow can be edited. */
export const canSaveSnippet = (c: BuilderContextValue) => !!c.props.onSaveSnippet && c.features.copyPaste && !c.readOnly;
/** The snippets that can be inserted now: none in a read-only editor or without copy and paste. */
export const snippetsOf = (c: BuilderContextValue): WorkflowSnippet[] => (c.features.copyPaste && !c.readOnly ? (c.props.snippets ?? []) : []);

/** Saves the selected steps, and the connections between them, as a snippet named `name`. True once the host has it. */
export async function saveSnippet(c: BuilderContextValue, name: string): Promise<boolean> {
  const { store, props, actions, t } = c;
  const ids = store.getState().selection;
  if (!ids.length || !canSaveSnippet(c)) return false;
  const d = store.getState().definition;
  const clip = ops.copySteps(d, ids);
  const snippet: WorkflowSnippet = {
    id: `snip_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name,
    nodes: clip.nodes,
    edges: clip.edges,
    schemaVersion: d.schemaVersion,
    createdAt: new Date().toISOString(),
  };
  try {
    await props.onSaveSnippet!(snippet);
  } catch (e) {
    actions.report('onSaveSnippet', e);
    actions.toast(t('snip.failed'), { tone: 'error' });
    return false;
  }
  const msg = t('snip.saved', { name });
  actions.toast(msg, { tone: 'success' });
  actions.announce(msg);
  return true;
}

/**
 * Inserts a snippet in the middle of the visible canvas, with new IDs, as a
 * paste is (`graph.paste`). It came from the host's storage, maybe saved in an
 * older format or another workspace, so it goes through the checks a pasted
 * or imported workflow does first. Returns the new steps' IDs.
 */
export function insertSnippet(c: BuilderContextValue, snippet: WorkflowSnippet): string[] | null {
  const { store, ui, registry, allowed, actions, t, flow, rootRef } = c;
  if (c.readOnly || ui.get().run.running) {
    actions.toast(t('ro.blocked'));
    return null;
  }
  const def = store.getState().definition;
  let read: ReturnType<typeof readSteps>;
  try {
    read = readSteps(JSON.stringify({ kraftwizard: 'steps/1', schemaVersion: snippet.schemaVersion, nodes: snippet.nodes, edges: snippet.edges }), { registry, allowed, current: def });
  } catch (e) {
    actions.toast(t('import.bad', { msg: (e as Error).message }), { tone: 'error' });
    return null;
  }
  const { nodes, edges } = read.clip;
  // The steps keep their shape, moved so their top-left step sits a little above the middle of the view.
  const box = rootRef.current?.querySelector('.kwwb-canvas')?.getBoundingClientRect();
  const at = box && box.width && flow.current ? flow.current.screenToFlowPosition({ x: box.left + box.width / 2 - ops.NODE_W / 2, y: box.top + box.height / 3 }) : null;
  const left = Math.min(...nodes.map((n) => n.x ?? 0));
  const top = Math.min(...nodes.map((n) => n.y ?? 0));
  // `paste` moves what it pastes 40 down and right, so a paste never lands on its original.
  const dx = at && nodes.length ? at.x - left - 40 : 0;
  const dy = at && nodes.length ? at.y - top - 40 : 0;
  const r = ops.paste(def, registry, { nodes: nodes.map((n) => ({ ...n, x: (n.x ?? 0) + dx, y: (n.y ?? 0) + dy })), edges }, allowed);
  if (!r.ok) return null;
  const refused = [...new Set([...read.refused, ...r.value.refused])];
  if (r.value.ids.length) store.apply(r.definition, { select: r.value.ids });
  const msg = refused.length ? t('paste.refused', { types: refused.join(', ') }) : t('snip.inserted', { name: snippet.name });
  actions.toast(msg, refused.length ? { tone: 'error' } : {});
  actions.announce(msg);
  return r.value.ids;
}
