/**
 * Each account's app connections, kept on the server with their secrets.
 * The editor only ever sees an ID, a label and a status (`list`); the
 * runtime gets the credentials when a step runs, for that run's account
 * only (`credentials`).
 */
import type { ConnectionAuth, CredentialsAdapter, Connection as RuntimeConnection } from '@kraftwizard/workflow-core';
import type { Connection, NewConnection } from '@kraftwizard/workflow-builder';

/** The kinds of connection this app's steps use. */
export const CONNECTION_TYPES = ['chat'];

interface Stored extends RuntimeConnection {
  tenantId: string;
  label: string;
  via: string;
}

/** Thrown for a connection request this app can't make. */
export class ConnectionError extends Error {}

const seed = (): Stored[] => [
  {
    id: 'conn_acme_chat',
    tenantId: 'acme',
    type: 'chat',
    label: 'Acme HQ',
    via: 'Chat · signed in',
    status: 'ok',
    auth: { kind: 'oauth2', accessToken: 'chat_acme_dev_token' },
    data: { workspace: 'Acme HQ' },
  },
  {
    id: 'conn_acme_chat_old',
    tenantId: 'acme',
    type: 'chat',
    label: 'Acme (old workspace)',
    via: 'Chat · signed in',
    status: 'needs_reauth',
    auth: { kind: 'oauth2', accessToken: 'chat_acme_revoked_token' },
    data: { workspace: 'Acme (old workspace)' },
  },
];

/** The editor's New connection dialog's values as runtime credentials. */
function authOf(input: NewConnection): ConnectionAuth {
  const v = input.values ?? {};
  const need = (name: string) => {
    if (!String(v[name] ?? '').trim()) throw new ConnectionError(`Fill in ${name}`);
    return String(v[name]);
  };
  switch (input.auth) {
    case 'apiKey':
      return { kind: 'apiKey', in: v.in === 'query' ? 'query' : 'header', name: v.name || 'X-API-Key', value: need('value') };
    case 'bearer':
      return { kind: 'bearer', token: need('token') };
    case 'basic':
      return { kind: 'basic', username: need('username'), password: need('password') };
    default:
      // An OAuth 2 scheme means running the provider's sign-in with these values; this example has no provider.
      throw new ConnectionError('Use an API key, a bearer token or basic auth here');
  }
}

export function createConnectionStore() {
  const all = seed();
  const visible = (c: Stored): Connection => ({ id: c.id, label: c.label, via: c.via, status: c.status ?? 'ok' });
  const mine = (tenantId: string, id: string) => all.find((c) => c.tenantId === tenantId && c.id === id);
  const nextId = (tenantId: string, type: string) => `conn_${tenantId}_${type}_${all.filter((c) => c.tenantId === tenantId).length + 1}`;
  const known = (type: string) => {
    if (!CONNECTION_TYPES.includes(type)) throw new ConnectionError(`This app has no ${type} connections`);
  };

  return {
    /** What the editor's connection picker lists: no secrets. */
    list(tenantId: string, type: string): Connection[] {
      return all.filter((c) => c.tenantId === tenantId && c.type === type).map(visible);
    },

    /** From the editor's own dialog (`connections.create`): the secrets stay here. */
    create(tenantId: string, input: NewConnection): Connection {
      known(input.type);
      const auth = authOf(input);
      const existing = input.reconnect ? mine(tenantId, input.reconnect) : undefined;
      if (existing) return visible(Object.assign(existing, { auth, status: 'ok' }));
      const label = input.label?.trim() || `${input.type} connection`;
      const created: Stored = { id: nextId(tenantId, input.type), tenantId, type: input.type, label, via: `Chat · ${input.auth}`, status: 'ok', auth, data: { workspace: label } };
      all.push(created);
      return visible(created);
    },

    /**
     * This app's own flow (`onRequestConnection`): in a real app, the chat
     * provider's consent screen, then a code exchanged for a token. Here the
     * token is made up.
     */
    authorize(tenantId: string, type: string, reconnect?: string): Connection {
      known(type);
      const auth: ConnectionAuth = { kind: 'oauth2', accessToken: `chat_${tenantId}_${Math.random().toString(36).slice(2)}` };
      const existing = reconnect ? mine(tenantId, reconnect) : undefined;
      if (existing) return visible(Object.assign(existing, { auth, status: 'ok' }));
      const label = `Chat workspace ${all.filter((c) => c.tenantId === tenantId && c.type === type).length + 1}`;
      const created: Stored = { id: nextId(tenantId, type), tenantId, type, label, via: 'Chat · signed in', status: 'ok', auth, data: { workspace: label } };
      all.push(created);
      return visible(created);
    },

    test(tenantId: string, id: string): { ok: boolean; message?: string } {
      const c = mine(tenantId, id);
      if (!c) return { ok: false, message: 'No such connection' };
      return c.status === 'needs_reauth' ? { ok: false, message: 'The workspace revoked access: reconnect it' } : { ok: true, message: `Connected to ${c.label}` };
    },

    /** The runtime's side: one account's connection, never another's. */
    credentials(secrets: (tenantId: string, name: string) => string | undefined): CredentialsAdapter {
      return {
        async secret(tenantId, name) {
          return secrets(tenantId, name);
        },
        async connection(tenantId, id) {
          const c = mine(tenantId, id);
          return c && { id: c.id, type: c.type, auth: c.auth, data: c.data, status: c.status };
        },
        async needsReauth(tenantId, id) {
          const c = mine(tenantId, id);
          if (c) c.status = 'needs_reauth';
        },
      };
    },
  };
}

export type ConnectionStore = ReturnType<typeof createConnectionStore>;
