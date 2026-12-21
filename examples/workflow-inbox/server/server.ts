/**
 * One backend per dev server, with one worker loop: it runs the steps after
 * each decision and ends requests nobody decided at their deadline. Kept
 * on `globalThis` so a reload of this module doesn't start an empty one.
 */
import { createInbox, type Inbox } from './backend';
import { createRoutes, type Routes } from './routes';

interface Server {
  inbox: Inbox;
  routes: Routes;
}

const holder = globalThis as typeof globalThis & { __kwInboxExample?: Server };

export function server(baseUrl: string): Server {
  if (!holder.__kwInboxExample) {
    const inbox = createInbox({ baseUrl });
    inbox.runtime.work({ concurrency: 2, pollMs: 200 });
    holder.__kwInboxExample = { inbox, routes: createRoutes(inbox) };
  }
  return holder.__kwInboxExample;
}
