/**
 * An in-page co-editing transport: every editor that joins a room
 * on one hub gets the others' messages. For tests, demos and the example
 * apps — a real host uses a WebSocket or a realtime service.
 */
import type { CollabAdapter, CollabMessage } from '../builder/types';

/** A hub to share between editors on one page; each joins with the hub as its `adapter`. */
export function createMemoryCollab(): CollabAdapter & { sent: CollabMessage[] } {
  const rooms = new Map<string, Set<(m: CollabMessage) => void>>();
  const sent: CollabMessage[] = [];
  return {
    sent,
    join(room, onMessage) {
      const members = rooms.get(room) ?? new Set();
      rooms.set(room, members);
      members.add(onMessage);
      return {
        send(m) {
          sent.push(m);
          // Like a network: later, and in order, to everyone else.
          const to = [...members].filter((fn) => fn !== onMessage);
          queueMicrotask(() => to.forEach((fn) => fn(JSON.parse(JSON.stringify(m)) as CollabMessage)));
        },
        leave() {
          members.delete(onMessage);
        },
      };
    },
  };
}
