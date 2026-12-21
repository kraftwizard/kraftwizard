/**
 * A co-editing session: sends this editor's edits as register ops,
 * merges everyone else's into the store — and into its undo history, so an
 * undo never reverts someone else's edit — and keeps presence and comments.
 * Loaded only when the host passes `collab`.
 */
import type { Store, UiState } from '../builder/context';
import type { EditorStore } from '../editor/store';
import type { CollabAdapter, CollabConnection, CollabMessage, Collaborator, WorkflowComment } from '../builder/types';
import { applyChanges, changesBetween, Registers } from './merge';

const HEARTBEAT = 15_000;
const GONE = 45_000;

/** What the editor's actions use to post comments. */
export interface CollabHandle {
  comment(c: WorkflowComment): void;
  stop(): void;
}

export async function startCollab(o: { store: EditorStore; ui: Store<UiState>; adapter: CollabAdapter; me: Collaborator; room: string }): Promise<CollabHandle> {
  const client = `${o.me.id}:${Math.random().toString(36).slice(2, 8)}`;
  const regs = new Registers(client);
  let last = o.store.getState().definition;
  let selection = o.store.getState().selection.join();
  let applying = false;
  let conn: CollabConnection | null = null;
  const send = (m: CollabMessage) => conn?.send(m);
  const presence = () => send({ type: 'presence', from: client, user: o.me, selection: o.store.getState().selection });
  const upsertComment = (c: WorkflowComment) => o.ui.set((s) => ({ comments: [...s.comments.filter((x) => x.id !== c.id), c].sort((a, b) => a.at.localeCompare(b.at)) }));
  const seen = (from: string, user: Collaborator, sel?: string[]) =>
    o.ui.set((s) => ({ peers: [...s.peers.filter((p) => p.client !== from), { client: from, user, selection: sel ?? s.peers.find((p) => p.client === from)?.selection ?? [], at: Date.now() }] }));

  const onMessage = (m: CollabMessage) => {
    if (m.from === client) return;
    if (m.type === 'hello') {
      seen(m.from, m.user);
      send({ type: 'state', from: client, to: m.from, ops: regs.snapshot(o.store.getState().definition), comments: o.ui.get().comments });
      presence();
    } else if (m.type === 'state' || m.type === 'ops') {
      if (m.type === 'state') {
        if (m.to !== client) return;
        for (const c of m.comments) upsertComment(c);
      }
      const won = regs.accept(m.ops);
      if (!won.length) return;
      applying = true;
      try {
        o.store.applyRemote((d) => applyChanges(d, won));
      } finally {
        applying = false;
      }
      last = o.store.getState().definition;
    } else if (m.type === 'presence') seen(m.from, m.user, m.selection);
    else if (m.type === 'leave') o.ui.set((s) => ({ peers: s.peers.filter((p) => p.client !== m.from) }));
    else if (m.type === 'comment') upsertComment(m.comment);
  };

  const off = o.store.subscribe(() => {
    const s = o.store.getState();
    if (s.definition !== last) {
      if (!applying) {
        const ops = regs.stamp(changesBetween(last, s.definition));
        if (ops.length) send({ type: 'ops', from: client, ops });
      }
      last = s.definition;
    }
    if (s.selection.join() !== selection) {
      selection = s.selection.join();
      presence();
    }
  });
  const beat = setInterval(() => {
    presence();
    o.ui.set((s) => ({ peers: s.peers.filter((p) => Date.now() - p.at < GONE) }));
  }, HEARTBEAT);
  conn = await o.adapter.join(o.room, onMessage);
  o.ui.set({ collab: true });
  send({ type: 'hello', from: client, user: o.me });
  presence();

  return {
    comment(c) {
      upsertComment(c);
      send({ type: 'comment', from: client, comment: c });
    },
    stop() {
      off();
      clearInterval(beat);
      send({ type: 'leave', from: client });
      conn?.leave();
      o.ui.set({ collab: false, peers: [] });
    },
  };
}
